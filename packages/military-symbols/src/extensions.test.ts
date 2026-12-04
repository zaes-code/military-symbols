import {afterEach, describe, expect, it} from 'vitest';
import {formatNumericSidc} from '@zaes/sidc';
import {getEntity} from '@zaes/sidc/catalog';
import {use2525D} from '@zaes/military-symbols/2525d';
import {use2525C} from '@zaes/military-symbols/2525c';
import {clearExtensions, extensionsVersion, onExtensionsChange, registerDecorator, registeredEntities, registerIcons, registerLayout} from './extensions.js';
import {amplifierFields, renderSymbol} from './render.js';
import {pathPoints, svgBounds, svgIssues} from './svgBounds.js';
import {isMilitarySidc, militaryDisplayName, militaryGlyph} from '@zaes/military-symbols/map';

const code = (entityCode: string, standardIdentity = '3', symbolSet = '10', extra: Record<string, string> = {}) => formatNumericSidc({version: '15', standardIdentity, symbolSet, entityCode, ...extra});
const L = 244.85;
const SQUARE = '<rect x="0" y="0" width="100" height="100" fill="black"/>';

afterEach(() => clearExtensions());

describe('svgBounds and svgIssues', () => {
    it('measures shapes under transforms, arcs and text', () => {
        expect(svgBounds('<g transform="translate(10 20) scale(2)"><rect x="1" y="2" width="3" height="4"/></g>')).toEqual([12, 24, 6, 8]);
        const arc = svgBounds('<path d="M0 0a10 10 0 0110 10"/>')!;
        expect(arc[2]).toBeCloseTo(10, 5);
        expect(arc[3]).toBeCloseTo(10, 5);
        expect(svgBounds('<circle cx="5" cy="5" r="5"/>')!.map((v) => Math.round(v))).toEqual([0, 0, 10, 10]);
        expect(svgBounds('<text x="50" y="40" font-size="20" text-anchor="middle">AB</text>')![1]).toBeCloseTo(25);
        expect(svgBounds('<g display="none"><rect width="9" height="9"/></g>')).toBeUndefined();
        expect(pathPoints('M1 1h2v3H0z')).toEqual([[1, 1], [3, 1], [3, 4], [0, 4]]);
    });

    it('refuses what the outputs do not draw alike, and what a host should not hand in', () => {
        expect(svgIssues(SQUARE)).toEqual([]);
        expect(svgIssues('<image href="x.png"/>').join()).toMatch(/<image> is not drawn alike/);
        expect(svgIssues('<path d="M0 0" style="fill:red"/>').join()).toMatch(/style is not taken/);
        expect(svgIssues('<path d="M0 0" onclick="x()"/>').join()).toMatch(/event handlers/);
        expect(svgIssues('<g><path d="M0 0"/>').join()).toMatch(/not closed/);
    });
});

describe('registerIcons', () => {
    it('draws a code the standard lacks, says so, names it, and undoes cleanly', () => {
        expect(getEntity('10', '199900')).toBeUndefined();
        const before = extensionsVersion();
        const undo = registerIcons([{set: '10', entity: '199900', name: 'Drone Team', path: ['Drone Team'], svg: SQUARE, viewBox: [0, 0, 100, 100]}], {name: 'house'});
        expect(extensionsVersion()).toBeGreaterThan(before);
        const r = renderSymbol(code('199900'));
        expect(r.extensions).toEqual(['icon:10 199900 (house)']);
        expect(r.problems.join()).toMatch(/not in symbol set 10 of the standard: drawn with the registered Drone Team/);
        expect(r.svg).toContain('<rect x="0" y="0" width="100" height="100" fill="#000000"/>');
        expect(registeredEntities().map((e) => e.name)).toEqual(['Drone Team']);
        expect(isMilitarySidc(code('199900'))).toBe(true);
        expect(militaryDisplayName(code('199900'))).toBe('Drone Team');
        undo();
        expect(renderSymbol(code('199900')).extensions).toEqual([]);
        expect(renderSymbol(code('199900')).problems.join()).toMatch(/not in symbol set 10/);
        expect(isMilitarySidc(code('199900'))).toBe(false);
    });

    it('fits a drawing into the main sector at the standard size (0.4L tall, centered)', () => {
        registerIcons([{set: '10', entity: '199900', svg: SQUARE, viewBox: [0, 0, 100, 100]}]);
        const r = renderSymbol(code('199900'), {size: L, frame: false, fill: false});
        const icon = r.svg.match(/scale\(([\d.]+)\)/)!;
        expect(Number(icon[1]) * 100).toBeCloseTo(L * 0.4, 0);
        // Centered on the octagon: the translate puts the square's center on (306, 396).
        const [tx, ty] = r.svg.match(/translate\(([-\d.]+) ([-\d.]+)\)/)!.slice(1).map(Number);
        expect(tx + 50 * Number(icon[1])).toBeCloseTo(306, 1);
        expect(ty + 50 * Number(icon[1])).toBeCloseTo(396, 1);
    });

    it('fits wide drawings by width, and the full octagon inside it', () => {
        registerIcons([
            {set: '10', entity: '199901', svg: '<rect width="400" height="10"/>', viewBox: [0, 0, 400, 10]},
            {set: '10', entity: '199902', svg: SQUARE, viewBox: [0, 0, 100, 100], fit: 'octagon'},
        ]);
        const k = (c: string) => Number(renderSymbol(code(c)).svg.match(/scale\(([\d.]+)\)/)![1]);
        expect(400 * k('199901')).toBeLessThanOrEqual(206.01);
        const side = 100 * k('199902');
        expect(side).toBeGreaterThan(150);
        expect(side).toBeLessThan(OCTAGON_WIDTH);
    });

    it('requires override to replace a standard drawing, and recolors black like the standard icons', () => {
        expect(() => registerIcons([{set: '10', entity: '121100', svg: SQUARE}])).toThrow(/override: true/);
        registerIcons([{set: '10', entity: '121100', svg: '<path d="M250 380h112v30H250z" fill="black"/>', override: true}]);
        const r = renderSymbol(code('121100'), {iconColor: '#123456'});
        expect(r.extensions).toEqual(['icon:10 121100 (icons)']);
        expect(r.problems).toEqual([]);
        expect(r.svg).toContain('fill="#123456"');
        // A standard code keeps its catalog name unless one is given.
        expect(registeredEntities()).toEqual([]);
    });

    it('is atomic: one bad entry registers nothing, and the error lists every one', () => {
        expect(() =>
            registerIcons([
                {set: '10', entity: '199900', svg: SQUARE},
                {set: '10', entity: '12', svg: SQUARE},
                {set: '45', entity: '199900', svg: SQUARE},
                {set: '10', entity: '199903', svg: '<image href="a.png"/>'},
                {set: '10', modifier: '99', svg: SQUARE},
            ]),
        ).toThrow(/entry 2.*six digits[\s\S]*entry 3.*not drawn by this library[\s\S]*entry 4.*<image>[\s\S]*entry 5.*sector/);
        expect(renderSymbol(code('199900')).extensions).toEqual([]);
    });

    it('draws sector modifiers, a set table and a common one, in their sectors', () => {
        registerIcons([
            {set: '15', modifier: '11', sector: 1, svg: SQUARE, viewBox: [0, 0, 100, 100]},
            {modifier: '199', sector: 2, svg: SQUARE, viewBox: [0, 0, 100, 100]},
        ]);
        const r = renderSymbol(code('120101', '3', '15', {sector1: '11', sector2: '99', sector2Identifier: '1'}));
        expect(r.extensions).toEqual(['modifier:15 11 sector 1 (icons)', 'modifier:199 sector 2 (icons)']);
        expect(r.problems.filter((p) => p.includes('no drawing'))).toEqual([]);
        const ys = [...r.svg.matchAll(/translate\(([-\d.]+) ([-\d.]+)\) scale\(([\d.]+)\)/g)].map((m) => Number(m[2]) + 50 * Number(m[3]));
        expect(ys[0]).toBeCloseTo(314, 0);
        expect(ys[1]).toBeCloseTo(478, 0);
    });

    it('applies to 2525D drawings too, unless limited to one standard', () => {
        use2525D();
        const d = formatNumericSidc({version: '11', standardIdentity: '3', symbolSet: '10', entityCode: '199900'}).slice(0, 20);
        const undo = registerIcons([{set: '10', entity: '199900', svg: SQUARE}], {standard: '2525E'});
        expect(renderSymbol(d).extensions).toEqual([]);
        undo();
        registerIcons([{set: '10', entity: '199900', svg: SQUARE}]);
        expect(renderSymbol(d).extensions).toEqual(['icon:10 199900 (icons)']);
    });

    it('the latest registration of a code wins, and undoing it brings back the one before', () => {
        registerIcons([{set: '10', entity: '199900', svg: SQUARE}], {name: 'first'});
        const second = registerIcons([{set: '10', entity: '199900', svg: SQUARE}], {name: 'second'});
        expect(renderSymbol(code('199900')).extensions).toEqual(['icon:10 199900 (second)']);
        second();
        expect(renderSymbol(code('199900')).extensions).toEqual(['icon:10 199900 (first)']);
    });
});

describe('house style on a registered icon', () => {
    const HOUSE = {frameColor: {friend: '#00507a', hostile: '#8a0000'}, fillColor: {friend: '#cce8f4'}, iconColor: '#004466', lineWeight: 2};

    it('styles that icon only; standard symbols beside it keep their colors', () => {
        registerIcons([{set: '10', entity: '199900', name: 'Drone Team', svg: SQUARE, viewBox: [0, 0, 100, 100], style: HOUSE}]);
        const house = renderSymbol(code('199900'));
        expect(house.svg).toContain('stroke="#00507a"');
        expect(house.svg).toContain('fill="#cce8f4"');
        expect(house.svg).toContain('fill="#004466"');
        expect(renderSymbol(code('199900', '6')).svg).toContain('stroke="#8a0000"');
        const standard = renderSymbol(code('121100'));
        expect(standard.svg).not.toMatch(/#00507a|#cce8f4|#004466/);
        expect(standard.svg).toBe(renderSymbol(code('121100'), {}).svg);
    });

    it('wins over the display options, but monochrome and unfilled keep their single colors', () => {
        registerIcons([{set: '10', entity: '199900', svg: SQUARE, viewBox: [0, 0, 100, 100], style: HOUSE}]);
        expect(renderSymbol(code('199900'), {frameColor: '#ff00ff'}).svg).not.toContain('#ff00ff');
        const mono = renderSymbol(code('199900'), {monochrome: '#333333'});
        expect(mono.svg).not.toMatch(/#00507a|#004466/);
        expect(mono.svg).toContain('#333333');
        const plain = renderSymbol(code('199900'), {monochrome: '#333333', size: 50});
        registerIcons([{set: '10', entity: '199900', svg: SQUARE, viewBox: [0, 0, 100, 100], style: {lineWeight: 1}}], {name: 'thin'});
        expect(renderSymbol(code('199900'), {monochrome: '#333333', size: 50}).width).toBeLessThan(plain.width);
    });

    it('is checked when registered, and only for icons', () => {
        expect(() => registerIcons([{set: '10', entity: '199900', svg: SQUARE, style: {frameColor: {ally: 'red'}} as never}])).toThrow(/style.frameColor.ally is not a standard identity/);
        expect(() => registerIcons([{set: '10', entity: '199900', svg: SQUARE, style: {lineWeight: 0}}])).toThrow(/lineWeight must be above 0/);
        expect(() => registerIcons([{set: '10', entity: '199900', svg: SQUARE, style: {monochrome: '#000'} as never}])).toThrow(/style.monochrome is not one of/);
        expect(() => registerIcons([{set: '15', modifier: '11', sector: 1, svg: SQUARE, style: {iconColor: 'red'}}])).toThrow(/style is for icons/);
    });

    it('reaches the map: a styled glyph differs from the same icon unstyled', () => {
        const name = code('199900');
        const undo = registerIcons([{set: '10', entity: '199900', svg: SQUARE, viewBox: [0, 0, 100, 100]}]);
        const plain = JSON.stringify(militaryGlyph({name}));
        undo();
        registerIcons([{set: '10', entity: '199900', svg: SQUARE, viewBox: [0, 0, 100, 100], style: HOUSE}]);
        const styled = JSON.stringify(militaryGlyph({name}));
        expect(styled).not.toBe(plain);
        expect(styled).toContain('#00507a');
    });
});

describe('registerLayout', () => {
    it('places fields where the host says, and amplifierFields follows it', () => {
        const before = renderSymbol(code('121100'), {amplifiers: {T: 'ALPHA'}});
        const undo = registerLayout({name: 'house', frameShapes: ['3'], left: [['T'], ['W']], right: [['AP']]});
        const r = renderSymbol(code('121100'), {amplifiers: {T: 'ALPHA', AP: 'TGT1', M: 'DIV'}});
        expect(r.extensions).toEqual(['layout:house']);
        expect(r.svg).toMatch(/text-anchor="end"[^>]*>ALPHA</);
        expect(r.svg).toContain('TGT1');
        expect(r.problems.join()).toMatch(/registered layout "house" has no place for M/);
        expect(amplifierFields(code('121100')).map((f) => f.field)).toEqual(expect.arrayContaining(['T', 'W', 'AP']));
        expect(amplifierFields(code('121100')).map((f) => f.field)).not.toContain('M');
        // Another frame shape keeps its figure.
        expect(renderSymbol(code('110000', '3', '01')).extensions).toEqual([]);
        undo();
        expect(renderSymbol(code('121100'), {amplifiers: {T: 'ALPHA'}}).svg).toBe(before.svg);
    });

    it('refuses fields it cannot place and frame shapes that do not exist', () => {
        expect(() => registerLayout({left: [['AO']]})).toThrow(/AO is not a Table VI text field/);
        expect(() => registerLayout({left: [['T']], right: [['T']]})).toThrow(/T is placed twice/);
        expect(() => registerLayout({frameShapes: ['Z'], left: [['T']]})).toThrow(/frame shape "Z"/);
    });

    it('narrows by a predicate', () => {
        registerLayout({name: 'hostile', accepts: (s) => s.standardIdentity === '6', left: [['T']]});
        expect(renderSymbol(code('121100', '6'), {amplifiers: {T: 'A'}}).extensions).toEqual(['layout:hostile']);
        expect(renderSymbol(code('121100', '3'), {amplifiers: {T: 'A'}}).extensions).toEqual([]);
        // Named only once it places something.
        expect(renderSymbol(code('121100', '6')).extensions).toEqual([]);
    });
});

describe('colors by identity', () => {
    it('gives each identity its color, falling back along Table XV rows', () => {
        const options = {frameColor: {hostile: '#ff00ff', unknown: '#00ff00'}, fillColor: {friend: '#abcdef'}, textColor: {hostile: '#990000'}};
        expect(renderSymbol(code('121100', '6'), options).svg).toContain('stroke="#ff00ff"');
        expect(renderSymbol(code('121100', '3'), options).svg).not.toContain('#ff00ff');
        // Pending takes unknown's color; assumed friend takes friend's.
        // (A pending frame's dots are filled shapes in the frame's color.)
        expect(renderSymbol(code('121100', '0'), options).svg).toMatch(/fill="#00ff00" data-frame-line/);
        expect(renderSymbol(code('121100', '2'), options).svg).toContain('fill="#abcdef"');
        expect(renderSymbol(code('121100', '6'), {...options, amplifiers: {T: 'X1'}}).svg).toMatch(/fill="#990000"[^>]*>X1</);
    });
});

describe('registerDecorator', () => {
    it('draws over or under the symbol, grows the picture, and says which ran', () => {
        const plain = renderSymbol(code('121100'));
        registerDecorator({name: 'ring', draw: (c) => `<circle cx="${c.anchor.x}" cy="${c.anchor.y}" r="200" fill="none" stroke="red" stroke-width="${4 * c.unitsPerPixel}"/>`});
        registerDecorator({name: 'under', below: true, accepts: (s) => s.standardIdentity === '3', draw: () => ({svg: '<rect x="300" y="390" width="12" height="12"/>', box: [300, 390, 12, 12]})});
        const r = renderSymbol(code('121100'));
        expect(r.extensions).toEqual(['decorator:ring', 'decorator:under']);
        expect(r.width).toBeGreaterThan(plain.width);
        // The plain symbol's first element (its frame) comes after the one drawn below, and its last before the ring.
        const body = plain.svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
        const first = body.slice(0, body.indexOf('>') + 1);
        expect(r.svg.indexOf('<rect x="300"')).toBeLessThan(r.svg.indexOf(first));
        expect(r.svg.lastIndexOf('<circle')).toBeGreaterThan(r.svg.indexOf(first));
        expect(renderSymbol(code('121100', '6')).extensions).toEqual(['decorator:ring']);
    });

    it('a decorator that fails or draws what the outputs cannot is left out with a problem', () => {
        registerDecorator({name: 'boom', draw: () => {
            throw new Error('no data');
        }});
        registerDecorator({name: 'pic', draw: () => '<image href="x"/>'});
        const r = renderSymbol(code('121100'));
        expect(r.extensions).toEqual([]);
        expect(r.problems).toEqual(expect.arrayContaining(['decorator "boom" failed: no data', expect.stringMatching(/decorator "pic" not drawn: <image>/)]));
    });
});

describe('maps follow registrations', () => {
    it('redraws a cached glyph and tells listeners', () => {
        let calls = 0;
        const stop = onExtensionsChange(() => calls++);
        const name = code('121100');
        const before = JSON.stringify(militaryGlyph({name}));
        registerDecorator({name: 'dot', draw: () => '<circle cx="306" cy="250" r="20" fill="red"/>'});
        expect(JSON.stringify(militaryGlyph({name}))).not.toBe(before);
        expect(calls).toBe(1);
        stop();
    });
});

const OCTAGON_WIDTH = 245.84;

describe('restyling a real code without redrawing it', () => {
    const STYLE = {frameColor: '#123456', iconColor: '#654321'};

    it('keeps the standard drawing and applies only the style, named as a restyle', () => {
        registerIcons([{set: '10', entity: '121100', override: true, style: STYLE}], {name: 'house'});
        const r = renderSymbol(code('121100'));
        expect(r.extensions).toEqual(['style:10 121100 (house)']);
        expect(r.problems).toEqual([]);
        // The same as the standard drawing given those colors as options.
        expect(r.svg).toBe(renderSymbol(code('121100'), STYLE).svg);
        // Other codes keep their doctrinal colors.
        expect(renderSymbol(code('121102')).svg).not.toContain('#123456');
    });

    it('refuses a restyle with no style, no override, a code the standard does not draw, or a modifier', () => {
        expect(() => registerIcons([{set: '10', entity: '121100', override: true}])).toThrow(/without an svg, give override: true and a style/);
        expect(() => registerIcons([{set: '10', entity: '121100', style: STYLE}])).toThrow(/set override: true/);
        expect(() => registerIcons([{set: '10', entity: '199900', override: true, style: STYLE}])).toThrow(/the standard draws nothing for 10 199900/);
        expect(() => registerIcons([{set: '15', modifier: '11', sector: 1}])).toThrow(/a sector modifier needs its svg/);
    });
});

describe('overrides reaching letter codes (letterCodes)', () => {
    const INFANTRY = 'SFGPUCI----';
    const MARK = '<rect x="0" y="0" width="100" height="100" fill="#000000"/>';

    it('leave letter codes as their standard prints them unless asked', () => {
        use2525C();
        const plain = renderSymbol(INFANTRY);
        registerIcons([{set: '10', entity: '121100', svg: SQUARE, viewBox: [0, 0, 100, 100], override: true, style: {frameColor: '#123456'}}]);
        expect(renderSymbol(INFANTRY).svg).toBe(plain.svg);
        expect(renderSymbol(INFANTRY).extensions).toEqual([]);
    });

    it('with letterCodes, draw the registered icon in the 2525C frame, with the style', () => {
        use2525C();
        const plain = renderSymbol(INFANTRY);
        const frame = plain.svg.replace(/^<svg[^>]*>/, '').match(/^<path[^>]*>/)![0];
        registerIcons([{set: '10', entity: '121100', svg: SQUARE, viewBox: [0, 0, 100, 100], override: true, style: {iconColor: '#654321'}}], {letterCodes: true, name: 'house'});
        const r = renderSymbol(INFANTRY);
        expect(r.extensions).toEqual(['icon:10 121100 (house)']);
        expect(r.svg).toContain(MARK.replace('#000000', '#654321'));
        // The 2525C frame is still the font's own.
        expect(r.svg.replace(/^<svg[^>]*>/, '').startsWith(frame.replace(/>$/, ''))).toBe(true);
    });

    it('a restyle with letterCodes keeps the 2525C glyphs and applies the style', () => {
        use2525C();
        const STYLE = {frameColor: '#123456', iconColor: '#654321'};
        registerIcons([{set: '10', entity: '121100', override: true, style: STYLE}], {letterCodes: true});
        const r = renderSymbol(INFANTRY);
        expect(r.extensions).toEqual(['style:10 121100 (icons)']);
        expect(r.svg).toBe(renderSymbol(INFANTRY, STYLE).svg);
    });
});

describe('host drawings every output reads alike', () => {
    afterEach(() => clearExtensions());
    type Part = {stroke?: string; fill?: string; width: number; d?: string; text?: string};
    const partsOf = (code: string) => militaryGlyph({name: code}).parts as unknown as Part[];
    const strokes = (code: string) => partsOf(code).filter((p) => p.stroke === '#000000' && p.fill === 'none' && p.width > 0).map((p) => Math.round(p.width * 10) / 10);

    it('takes single quotes, px lengths, numeric references and skew on the map as in the SVG', () => {
        registerIcons([
            {set: '10', entity: '199970', name: 'Quotes', svg: "<path d='M250 350 L360 440' stroke='#000000' stroke-width='12' fill='none'/>"},
            {set: '10', entity: '199971', name: 'Px', svg: '<path d="M250 350 L360 440" stroke="#000000" stroke-width="12px" fill="none"/>'},
            {set: '10', entity: '199972', name: 'Skew', svg: '<g transform="skewX(30)"><rect x="300" y="350" width="40" height="40" fill="#000000"/></g>'},
            {set: '10', entity: '199973', name: 'Dash', svg: '<text x="306" y="400" font-size="60">A&#8212;B</text>'},
        ]);
        const code = (e: string) => formatNumericSidc({standardIdentity: '3', symbolSet: '10', entityCode: e});
        expect(strokes(code('199970')).length).toBe(1);
        expect(strokes(code('199971')).length).toBe(1);
        expect(strokes(code('199970'))).toEqual(strokes(code('199971')));
        // The skewed square is a parallelogram on the map: its top and bottom edges start at different x.
        const skew = partsOf(code('199972')).at(-1)!;
        const xs = [...skew.d!.matchAll(/[ML]([\d.-]+) /g)].map((m) => Number(m[1]));
        expect(new Set(xs.map((x) => Math.round(x))).size).toBeGreaterThan(2);
        const text = partsOf(code('199973')).find((p) => p.text)!;
        expect(text.text).toBe('A—B');
    });
});
