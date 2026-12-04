import {formatNumericSidc, type NumericSidcFields} from '@zaes/sidc';
import {listEntities} from '@zaes/sidc/catalog';
import {renderSymbol} from '@zaes/military-symbols';

const code = (fields: NumericSidcFields) => formatNumericSidc(fields);
const FRIEND_INFANTRY = code({standardIdentity: '3', symbolSet: '10', entityCode: '121100'});

describe('renderSymbol', () => {
    it('takes null options as the defaults, and reports a code that is not a string', () => {
        expect(renderSymbol(FRIEND_INFANTRY, null as never).problems).toEqual([]);
        expect(renderSymbol(null as never).invalid).toBe(true);
        expect(renderSymbol(123 as never).invalid).toBe(true);
    });

    it('writes well-formed SVG for hostile text, and replaces option values that are not numbers', () => {
        const wellFormed = (s: string) => !s.includes('\u0001') && !/[\uD800-\uDFFF]/.test(s.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, ''));
        expect(wellFormed(renderSymbol(FRIEND_INFANTRY, {amplifiers: {T: 'A\u0001B'}}).svg)).toBe(true);
        expect(wellFormed(renderSymbol(FRIEND_INFANTRY, {amplifiers: {T: 'A'.repeat(29) + '\u{1F600}'}}).svg)).toBe(true);
        const r = renderSymbol(FRIEND_INFANTRY, {outlineWidth: NaN, colorMode: 'neon' as never, fillOpacity: 2});
        expect(r.svg).not.toMatch(/NaN|undefined/);
        expect(r.problems.length).toBe(3);
    });

    it('draws a friend infantry unit: frame, fill and icon, anchored at the octagon center', () => {
        const r = renderSymbol(FRIEND_INFANTRY);
        expect(r.problems).toEqual([]);
        expect(r.svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
        expect(r.svg).toContain('fill="rgb(128,224,255)"'); // Table XV, friend, light
        expect(r.anchor.x).toBeCloseTo(r.octagon.x + r.octagon.width / 2, 0);
        expect(r.anchor.y).toBeCloseTo(r.octagon.y + r.octagon.height / 2, 0);
    });

    it('sizes the octagon to `size` pixels', () => {
        expect(renderSymbol(FRIEND_INFANTRY, {size: 100}).octagon.height).toBeCloseTo(100, 1);
        expect(renderSymbol(FRIEND_INFANTRY, {size: 30}).octagon.height).toBeCloseTo(30, 1);
    });

    it('colors by Table XV range and identity, suspect in its own orange', () => {
        expect(renderSymbol(code({standardIdentity: '6', symbolSet: '10', entityCode: '121100'})).svg).toContain('rgb(255,128,128)');
        expect(renderSymbol(code({standardIdentity: '5', symbolSet: '10', entityCode: '121100'})).svg).toContain('rgb(255,229,153)');
        expect(renderSymbol(FRIEND_INFANTRY, {colorMode: 'dark'}).svg).toContain('rgb(0,107,140)');
        const unfilled = renderSymbol(FRIEND_INFANTRY, {unfilled: true}).svg;
        expect(unfilled).toContain('stroke="rgb(0,255,255)"'); // Table XVI
        expect(unfilled).not.toContain('rgb(128,224,255)');
    });

    it('draws suspect in the 2525E orange only: red for 2525D, APP-6(E) and letter codes (2525D and APP-6(E) Tables XV, 1-15)', () => {
        const suspect = (version: string) => renderSymbol(code({version, standardIdentity: '5', symbolSet: '10', entityCode: '121100'}));
        expect(suspect('15').svg).toContain('rgb(255,229,153)');
        expect(suspect('13').svg).toContain('rgb(255,229,153)');
        for (const version of ['10', '11', '14', '16']) {
            expect(suspect(version).svg).toContain('rgb(255,128,128)');
            expect(suspect(version).svg).not.toContain('rgb(255,229,153)');
        }
        expect(renderSymbol(code({version: '11', standardIdentity: '5', symbolSet: '10', entityCode: '121100'}), {unfilled: true}).svg).toContain('stroke="rgb(255,0,0)"');
        expect(renderSymbol(code({version: '15', standardIdentity: '5', symbolSet: '10', entityCode: '121100'}), {unfilled: true}).svg).toContain('stroke="rgb(255,188,1)"');
    });

    it('draws a planned friend dashed, and never a separate planned frame for always-dashed identities', () => {
        const planned = renderSymbol(code({standardIdentity: '3', symbolSet: '10', status: '1', entityCode: '121100'}));
        // Dashes drawn as filled shapes along the outline, evenly spaced (frame-dashes.mjs).
        expect(planned.svg).toContain('data-frame-line');
        expect(renderSymbol(code({standardIdentity: '3', symbolSet: '10', entityCode: '121100'})).svg).not.toContain('data-frame-line');
        expect(planned.problems).toEqual([]);
        const suspectPlanned = renderSymbol(code({standardIdentity: '5', symbolSet: '10', status: '1', entityCode: '121100'}));
        expect(suspectPlanned.problems).toEqual([]);
    });

    it('anchors a headquarters at the foot of its staff', () => {
        const hq = renderSymbol(code({standardIdentity: '3', symbolSet: '10', hqTfDummy: '2', entityCode: '121100'}));
        expect(hq.problems).toEqual([]);
        expect(hq.anchor.y).toBeGreaterThan(hq.octagon.y + hq.octagon.height);
        expect(hq.anchor.x).toBeLessThan(hq.octagon.x);
        // Feint/dummy task force has no combined drawing; it is composed of its marks.
        expect(renderSymbol(code({standardIdentity: '3', symbolSet: '10', hqTfDummy: '5', entityCode: '121100'})).problems).toEqual([]);
    });

    it('draws echelons, sector modifiers and the common modifier tables', () => {
        expect(renderSymbol(code({standardIdentity: '3', symbolSet: '10', amplifyingDescriptor: '16', entityCode: '121100'})).problems).toEqual([]);
        expect(renderSymbol(code({standardIdentity: '6', symbolSet: '01', entityCode: '110100', sector2: '04'})).problems).toEqual([]);
        const common = renderSymbol(code({standardIdentity: '3', symbolSet: '10', entityCode: '121100', sector1: '40', sector1Identifier: '1'}));
        expect(common.problems).toEqual([]);
    });

    it('draws every echelon of Table A-VIII over every frame family (Table VII)', () => {
        for (const standardIdentity of ['0', '3', '4', '6'])
            for (const amplifyingDescriptor of ['11', '12', '13', '14', '15', '16', '17', '18', '21', '22', '23', '24', '25', '26'])
                expect(renderSymbol(code({standardIdentity, symbolSet: '10', amplifyingDescriptor, entityCode: '121100'})).problems).toEqual([]);
        // Company is the same bar for unknown and friend, at its family's height.
        const bar = (si: string) => /<line[^>]*stroke-width="10" x1="306" x2="306"[^>]*>/.exec(renderSymbol(code({standardIdentity: si, symbolSet: '10', amplifyingDescriptor: '15', entityCode: '121100'})).svg)?.[0];
        expect(bar('0')).toBeDefined();
        expect(bar('3')).toBeDefined();
    });

    it('draws the leadership amplifier over a dismounted individual of every frame family, and only there (5.3.9, Figure 28)', () => {
        const leader = (standardIdentity: string, symbolSet = '27', entityCode = '110201') => renderSymbol(code({standardIdentity, symbolSet, amplifyingDescriptor: '71', entityCode}));
        for (const standardIdentity of ['0', '1', '2', '3', '4', '5', '6']) {
            const r = leader(standardIdentity);
            expect(r.problems, standardIdentity).toEqual([]);
            expect(r.svg).toMatch(/<polyline fill="none" points="[\d. ]+ 306 [\d.]+ [\d. ]+" stroke="#000000"[^>]*stroke-width="10"/);
            // Above the frame: the picture is taller than the plain symbol's.
            expect(r.height).toBeGreaterThan(renderSymbol(code({standardIdentity, symbolSet: '27', entityCode: '110201'})).height);
        }
        expect(leader('3', '10', '121100').problems).toEqual(['the leadership amplifier (71) is used with dismounted individual symbols only (5.3.9): not drawn']);
    });

    it('draws the headquarters, task force and dummy marks Table VI gives dismounted individuals, activities and cyberspace', () => {
        const marks = (standardIdentity: string, symbolSet: string, hqTfDummy: string, entityCode: string) => renderSymbol(code({standardIdentity, symbolSet, hqTfDummy, entityCode}));
        for (const standardIdentity of ['1', '3', '4', '6']) {
            // Dismounted individuals: feint/dummy (AB: sets 10, 15, 20, 27), a dashed inverted V.
            const dummy = marks(standardIdentity, '27', '1', '110201');
            expect(dummy.problems, standardIdentity).toEqual([]);
            expect(dummy.svg).toMatch(/stroke-dasharray/);
            // Activities and cyberspace: headquarters staff and task force (S: units, installations and activities; D: unit or activities; Table K-II).
            for (const [set, entity] of [['40', '110100'], ['60', '110100']]) {
                const r = marks(standardIdentity, set, '6', entity);
                expect(r.problems, `${standardIdentity} ${set}`).toEqual([]);
                // The staff's foot is the anchor, an octagon height below the frame.
                expect(r.anchor.y).toBeGreaterThan(r.octagon.y + r.octagon.height);
            }
        }
        // The friend hexagon's dummy is its own: a right angle over the hexagon's upper corners (Figure 16).
        expect(marks('3', '27', '1', '110201').svg).toContain('points="175 323.3 304.1 194.2 433.2 323.3"');
        // A mark Table VI does not give the frame is reported, the others drawn.
        expect(marks('3', '27', '3', '110201').problems).toEqual(['Table VI gives frame shape 6 no headquarters amplifier: not drawn']);
        expect(marks('3', '60', '7', '110100').problems).toEqual(['Table VI gives frame shape 9 no feint/dummy amplifier: not drawn']);
        expect(marks('3', '60', '7', '110100').svg).toBe(marks('3', '60', '6', '110100').svg);
    });

    it('draws operational condition as slashes, or as Table XI bars', () => {
        const damaged = code({standardIdentity: '3', symbolSet: '15', status: '3', entityCode: '120101'});
        expect(renderSymbol(damaged).problems).toEqual([]);
        expect(renderSymbol(damaged, {condition: 'bar'}).svg).toContain('fill="rgb(255,255,0)"');
        expect(renderSymbol(code({standardIdentity: '3', symbolSet: '15', status: '2', entityCode: '120101'}), {condition: 'bar'}).svg).toContain('rgb(0,255,0)');
    });

    it('letters exercise and simulation frames (Tables II and III)', () => {
        const letter = (context: string, standardIdentity: string) => /<text[^>]*>([XJKS])<\/text>/.exec(renderSymbol(code({context, standardIdentity, symbolSet: '10', entityCode: '121100'})).svg)?.[1];
        expect(letter('1', '3')).toBe('X');
        expect(letter('1', '5')).toBe('J');
        expect(letter('1', '6')).toBe('K');
        expect(letter('2', '6')).toBe('S');
        expect(letter('5', '3')).toBe('X'); // restricted target in an exercise
        expect(letter('0', '3')).toBeUndefined();
    });

    it('draws the "?" in every unknown-dimension frame (Table I, 5.3.8), and in no other set\'s frame alone', () => {
        const question = /<text[^>]*>\?<\/text>/;
        for (const standardIdentity of ['0', '1', '2', '3', '4', '5', '6']) {
            for (const version of ['15', '13', '11', '14']) {
                const r = renderSymbol(code({version, standardIdentity, symbolSet: '00', entityCode: '000000'}));
                expect(r.problems.filter((p) => !p.includes("2525D's drawings"))).toEqual([]);
                expect(r.svg).toMatch(question);
            }
        }
        expect(renderSymbol(code({context: '1', standardIdentity: '1', symbolSet: '00', entityCode: '000000'})).svg).toMatch(question); // Table II
        // In the icon color: monochrome, and hidden with the icon.
        expect(renderSymbol(code({standardIdentity: '6', symbolSet: '00', entityCode: '000000'}), {monochrome: '#123456'}).svg).toMatch(/<text fill="#123456"[^>]*>\?<\/text>/);
        expect(renderSymbol(code({standardIdentity: '6', symbolSet: '00', entityCode: '000000'}), {icon: false}).svg).not.toMatch(question);
        // Every other set's 000000 is the frame alone (06 000000 is a part, and is not drawn there).
        for (const symbolSet of ['01', '02', '05', '06', '10', '15', '20', '30', '35']) expect(renderSymbol(code({standardIdentity: '3', symbolSet, entityCode: '000000'})).svg).not.toMatch(question);
    });

    it('sets the Joker and Faker marks against their friend-shaped frames (Table II)', () => {
        const svg = (fields: NumericSidcFields) => renderSymbol(code(fields)).svg;
        // A Faker battalion headquarters draws the friend frame family's staff and echelon, as a friend's.
        const marks = (s: string) => s.replace(/fill="[^"]*"/g, '').replace(/<text[^>]*>[XK]<\/text>/g, '');
        const unit = {symbolSet: '10', hqTfDummy: '2', amplifyingDescriptor: '16', entityCode: '121100'};
        expect(marks(svg({...unit, context: '1', standardIdentity: '6'}))).toBe(marks(svg({...unit, context: '1', standardIdentity: '3'})));
        // Its full-frame icons are the friend variants inside the rectangle.
        expect(marks(svg({context: '1', standardIdentity: '6', symbolSet: '10', entityCode: '121103'}))).toBe(marks(svg({context: '1', standardIdentity: '3', symbolSet: '10', entityCode: '121103'})));
        // 2525D and APP-6 air keeps its marks on the air frame they draw (the friend dome).
        const air = (si: string, version = '11', context = '1') => marks(renderSymbol(code({version, context, standardIdentity: si, symbolSet: '01', hqTfDummy: '2', entityCode: '110100'}), {standard: version === '11' ? '2525D' : undefined}).svg).replace(/^<svg[^>]*><path d="[^"]*"/, '');
        expect(air('6', '14')).toBe(air('3', '14'));
        // Cyberspace: the friend rectangle with its corner mark, not the hostile diamond.
        const cyber = renderSymbol(code({context: '1', standardIdentity: '6', symbolSet: '60', entityCode: '110100'}));
        expect(cyber.svg).toContain('<rect fill="rgb(255,128,128)"');
        expect(renderSymbol(code({context: '1', standardIdentity: '5', symbolSet: '60', entityCode: '110100'})).svg).toContain('<rect fill="rgb(255,229,153)"');
    });

    it('draws 2525E Joker and Faker space and air frames as the suspect and hostile houses (2525E Table II), 2525D and APP-6 as the dome', () => {
        const draw = (version: string, context: string, standardIdentity: string, symbolSet: string, more: NumericSidcFields = {}) =>
            renderSymbol(code({version, context, standardIdentity, symbolSet, entityCode: '000000', ...more})).svg.replace(/<text[^>]*>[JK]<\/text>/, '').replace(/^<svg[^>]*>/, ''); // the letter widens the picture
        for (const version of ['13', '15'])
            for (const set of ['01', '02', '05', '06'])
                for (const [exercise, reality] of [['5', '5'], ['6', '6']]) {
                    // The house is the reality suspect or hostile frame, lettered J or K.
                    expect(draw(version, '1', exercise, set)).toBe(draw(version, '0', reality, set));
                    // Its marks are the hostile family's, set for the house.
                    const marks = {hqTfDummy: '6', amplifyingDescriptor: '16'};
                    expect(draw(version, '1', exercise, set, marks)).toBe(draw(version, '0', reality, set, marks));
                }
        // Planned Faker: the dashed hostile house.
        expect(draw('15', '1', '6', '01', {status: '1'})).toBe(draw('15', '0', '6', '01', {status: '1'}));
        // 2525D keeps the dome (2525D Table II); APP-6(E), which has no exercise frames of its own (Annex A Table A-2 refers to MIL-STD-2525), keeps it too.
        for (const version of ['14', '16'])
            for (const id of ['5', '6']) expect(draw(version, '1', id, '01')).not.toBe(draw(version, '0', id, '01'));
        // Land frames are untouched: the Faker's land unit stays the friend rectangle.
        expect(draw('15', '1', '6', '10')).not.toBe(draw('15', '0', '6', '10'));
    });

    it('draws an exercise or simulation frame the drawings lack with the reality frame and its letter', () => {
        const r = renderSymbol(code({context: '2', standardIdentity: '2', symbolSet: '20', entityCode: '110000'}));
        expect(r.problems).toEqual(['no simulation frame for identity 2, shape 5: drawn with the reality frame', expect.stringContaining('reserved for the hierarchy')]);
        expect(r.svg).toContain('fill="rgb(128,224,255)"');
        expect(r.svg).toMatch(/>S<\/text>/);
    });

    it('marks a restricted target and a no-strike entity', () => {
        const restricted = renderSymbol(code({context: '3', standardIdentity: '6', symbolSet: '15', entityCode: '120101'}));
        const plain = renderSymbol(code({context: '0', standardIdentity: '6', symbolSet: '15', entityCode: '120101'}));
        expect(restricted.problems).toEqual([]);
        expect(restricted.svg.length).toBeGreaterThan(plain.svg.length);
    });

    it('frames 2525D and APP-6(E) signals intelligence by the dimension of its set (2525D Table A-III, APP-6(E) Table A-4)', () => {
        const frameOf = (version: string, set: string, shape = '0') => renderSymbol(code({version, standardIdentity: '3', symbolSet: set, entityCode: '000000', frameShape: shape})).svg;
        // Set 52, land equipment: the friend circle; 51, air; 64, cyberspace.
        expect(frameOf('16', '52')).toBe(frameOf('15', '15'));
        expect(frameOf('16', '51')).toBe(frameOf('15', '01'));
        // 64, cyberspace non-unit, takes the land equipment frame (APP-6(E) 9.2.3, Table 9-2), not set 60's.
        expect(frameOf('16', '64')).toBe(frameOf('15', '15'));
        // 50 is space in 2525D and APP-6(E), land equipment in 2525E (Appendix J's judgment call here).
        expect(frameOf('16', '50')).toBe(frameOf('15', '05'));
        expect(frameOf('15', '50')).toBe(frameOf('15', '15'));
    });

    it('frames APP-6(E) cyberspace non-unit symbols (set 64) as land equipment for every identity (9.2.3, Table 9-2)', () => {
        const draw = (version: string, standardIdentity: string, symbolSet: string, options = {}) =>
            renderSymbol(code({version, standardIdentity, symbolSet, entityCode: '000000'}), options).svg;
        for (const version of ['14', '16'])
            for (const identity of ['0', '1', '2', '3', '4', '5', '6']) {
                expect(draw(version, identity, '64'), `version ${version}, identity ${identity}`).toBe(draw(version, identity, '52'));
                expect(draw(version, identity, '64'), `version ${version}, identity ${identity}`).not.toBe(draw(version, identity, '60'));
                expect(draw(version, identity, '64', {standard: '2525D'})).toBe(draw(version, identity, '52', {standard: '2525D'}));
            }
        // Figure 9-3: the amplifiers sit as for land equipment.
        const fields = (set: string) => renderSymbol(code({version: '16', standardIdentity: '3', symbolSet: set, entityCode: '000000'}), {amplifiers: {T: 'T1', AS: 'USA', Z: '12'}}).svg;
        expect(fields('64')).toBe(fields('52'));
    });

    it('honors the frame-shape override (position 23)', () => {
        const asSea = renderSymbol(code({standardIdentity: '3', symbolSet: '50', entityCode: '110300', frameShape: 'A'}));
        const asAir = renderSymbol(code({standardIdentity: '3', symbolSet: '50', entityCode: '110300', frameShape: '2'}));
        expect(asSea.problems).toEqual([]);
        expect(asAir.problems).toEqual([]);
        expect(asSea.svg).not.toEqual(asAir.svg);
    });

    it('draws every display option of Table XIV, and a halo', () => {
        const TANK = code({standardIdentity: '6', symbolSet: '15', entityCode: '120101'});
        // Frame on, fill off.
        expect(renderSymbol(FRIEND_INFANTRY, {fill: false}).svg).toContain('fill="none"');
        // Frame off, fill on, icon on: the icon unframed in its identity's color, no fill shape.
        const unframed = renderSymbol(TANK, {frame: false});
        expect(unframed.svg).toContain('rgb(255,48,49)');
        expect(unframed.svg).not.toContain('rgb(255,128,128)');
        // A civilian icon's white fill takes the identity color when unframed.
        const cargo = code({standardIdentity: '6', symbolSet: '30', entityCode: '140101'}); // Merchant ship, cargo: white filled
        expect(renderSymbol(cargo).svg).toMatch(/fill="#FFFFFF"/i);
        expect(renderSymbol(cargo, {frame: false}).svg).not.toMatch(/fill="#FFFFFF"/i);
        // Frame off, fill on, icon off: a dot in the fill's color (Table XIV row 7), 0.15L across (5.3.11).
        expect(renderSymbol(TANK, {frame: false, icon: false}).svg).toMatch(/<circle[^>]*r="18.4" fill="rgb\(255,128,128\)"/);
        expect(renderSymbol(TANK, {frame: false, fill: false, icon: false}).svg).toMatch(/<circle[^>]*r="18.4" fill="#000000"/);
        // All off: a dot at the location.
        expect(renderSymbol(TANK, {frame: false, fill: false, icon: false}).svg).toContain('<circle');
        // Monochrome reaches every part, including shapes that fill black by default.
        const mono = renderSymbol(FRIEND_INFANTRY, {monochrome: '#333333'}).svg;
        expect(mono).not.toContain('rgb(');
        expect(mono).not.toContain('#000000');
        expect(renderSymbol(FRIEND_INFANTRY, {outlineWidth: 2}).svg).toContain('stroke="#ffffff"');
    });

    it('draws for a dark background on request: white lines and text, dotted frames still black and white (5.5 b)', () => {
        const unit = code({standardIdentity: '3', symbolSet: '10', hqTfDummy: '2', amplifyingDescriptor: '16', entityCode: '121100'});
        const light = renderSymbol(unit, {amplifiers: {T: 'A12'}}).svg;
        const dark = renderSymbol(unit, {amplifiers: {T: 'A12'}, darkBackground: true}).svg;
        expect(renderSymbol(unit, {amplifiers: {T: 'A12'}, darkBackground: false}).svg).toBe(light); // off by default
        expect(light).toContain('#000000');
        expect(dark).not.toContain('#000000');
        expect(dark.replace(/#FFFFFF/g, '#000000')).toBe(light.replace(/#ffffff/g, '#FFFFFF').replace(/#FFFFFF/g, '#000000'));
        expect(dark).toContain('rgb(128,224,255)'); // the fill is unchanged
        // A dotted frame: the white under the dots turns black, the dots white.
        const suspect = renderSymbol(code({standardIdentity: '5', symbolSet: '10', entityCode: '121100'}), {darkBackground: true}).svg;
        expect(suspect).toMatch(/stroke="#000000"/);
        expect(suspect).toMatch(/stroke="#FFFFFF"/);
        expect(suspect).toBe(renderSymbol(code({standardIdentity: '5', symbolSet: '10', entityCode: '121100'})).svg.replace(/#FFFFFF/g, '#TMP').replace(/#000000/g, '#FFFFFF').replace(/#TMP/g, '#000000'));
        // A space frame's black cap, a control measure and a halo's default color follow.
        expect(renderSymbol(code({standardIdentity: '6', symbolSet: '05', entityCode: '000000'}), {darkBackground: true}).svg).not.toContain('#000000');
        expect(renderSymbol(code({standardIdentity: '3', symbolSet: '25', entityCode: '130100'}), {darkBackground: true}).svg).not.toContain('#000000');
        expect(renderSymbol(unit, {amplifiers: {T: 'A12'}, darkBackground: true, textHalo: 2}).svg).toMatch(/stroke="#000000"[^>]*data-text-halo="true">A12</);
        // Monochrome and unfilled keep their colors.
        expect(renderSymbol(unit, {darkBackground: true, monochrome: '#123456'}).svg).toBe(renderSymbol(unit, {monochrome: '#123456'}).svg);
        expect(renderSymbol(unit, {darkBackground: true, unfilled: true}).svg).toBe(renderSymbol(unit, {unfilled: true}).svg);
    });

    it('writes a translucent fill once, whatever fill color is given', () => {
        for (const fillColor of ['#80E0FF', '#FFFF80', '#AAFFAA', '#FF8080', '#FFE599', '#FFFF00', '#123456'])
            for (const standardIdentity of ['0', '3', '4', '5', '6']) {
                const svg = renderSymbol(code({standardIdentity, symbolSet: '10', entityCode: '121100'}), {fillColor, fillOpacity: 0.35}).svg;
                for (const tag of svg.match(/<[^>]+>/g) ?? []) expect(tag.match(/ fill-opacity=/g)?.length ?? 0).toBeLessThanOrEqual(1);
                expect(svg).toContain(`fill="${fillColor}" fill-opacity="0.35"`);
            }
    });

    it('draws the marks of a frame in the frame color, and replaces every building-block fill', () => {
        const black = (svg: string) => (svg.match(/<(path|polygon|polyline|circle|ellipse|rect)\b[^>]*>/g) ?? []).filter((t) => !/\bfill=/.test(t) || /fill="#000(000|710)"/.test(t));
        for (const symbolSet of ['05', '20', '40', '60']) {
            const frame = code({standardIdentity: '3', symbolSet, entityCode: '000000'});
            expect(black(renderSymbol(frame, {monochrome: '#ff0000'}).svg)).toEqual([]);
            expect(black(renderSymbol(frame, {unfilled: true}).svg)).toEqual([]);
            expect(black(renderSymbol(frame).svg).length).toBeGreaterThan(0); // black by default
        }
        // A planned friend dismounted individual's frame fill is a building-block blue of its own.
        const planned = renderSymbol(code({standardIdentity: '3', symbolSet: '27', status: '1', entityCode: '110101'}), {monochrome: '#333333'}).svg;
        expect(planned).not.toMatch(/#80E1FF|#80e1ff|#8BD6F5|#faf183/);
    });

    it('turns the sector modifiers off for the entity-type level display', () => {
        const withModifier = code({standardIdentity: '6', symbolSet: '01', entityCode: '110100', sector2: '04'});
        expect(renderSymbol(withModifier, {modifiers: false}).svg.length).toBeLessThan(renderSymbol(withModifier).svg.length);
    });

    it('draws mine warfare as the MEDAL icon or the alternative (Appendix H)', () => {
        const mine = code({standardIdentity: '6', symbolSet: '36', entityCode: '110300'});
        const medal = renderSymbol(mine).svg;
        const alternative = renderSymbol(mine, {mineWarfare: 'alternative'}).svg;
        expect(medal).not.toEqual(alternative);
        // Small Object, Mine-Like has only the alternative form.
        expect(renderSymbol(code({standardIdentity: '6', symbolSet: '36', entityCode: '110700'})).problems).toEqual([]);
    });

    it('frames a MEDAL icon unfilled, in its identity color, and the alternative in the filled frame (H.7.2)', () => {
        const mine = code({standardIdentity: '3', symbolSet: '36', entityCode: '110000'});
        const medal = renderSymbol(mine).svg;
        expect(medal).toMatch(/<path d="[^"]*" fill="none" stroke="rgb\(0,255,255\)"/); // Table XVI friend
        expect(medal).toContain('fill="#FF0000"'); // the mine keeps its threat color
        expect(medal).not.toContain('rgb(128,224,255)');
        const alternative = renderSymbol(mine, {mineWarfare: 'alternative'}).svg;
        expect(alternative).toMatch(/<path d="[^"]*" fill="rgb\(128,224,255\)" stroke="#000000"/);
        // Only an alternative form: the normal frame.
        expect(renderSymbol(code({standardIdentity: '3', symbolSet: '36', entityCode: '110700'})).svg).toContain('rgb(128,224,255)');
    });

    it('draws no amplifiers on a mine warfare symbol (5.3.7, H.7.1)', () => {
        const mine = code({standardIdentity: '6', symbolSet: '36', entityCode: '110000', hqTfDummy: '1', amplifyingDescriptor: '61'});
        const r = renderSymbol(mine, {amplifiers: {T: 'M1', W: '141200ZNOV2026'}});
        expect(r.fields).toEqual([]);
        expect(r.svg).not.toContain('M1');
        expect(r.problems).toEqual([
            'mine warfare symbols take no amplifiers (H.7.1): headquarters/task force/dummy and amplifying descriptor not drawn',
            'a mine warfare symbol (H.7.1) has no place for T, W: not drawn',
        ]);
        expect(r.svg).toBe(renderSymbol(code({standardIdentity: '6', symbolSet: '36', entityCode: '110000'})).svg);
    });

    it('says why it cannot draw something', () => {
        expect(renderSymbol(code({standardIdentity: '3', symbolSet: '15', entityCode: '120100'})).problems).toEqual(['Armored (120100) is reserved for the hierarchy and has no icon']);
        expect(renderSymbol('SFGPUCI---*****').problems).toContain("a 2525C letter code: call use2525C(), in @zaes/military-symbols/2525c, to draw these");
    });

    it('draws the invalid symbol, an inverted "?" in a yellow clover frame, for a code it cannot read or translate (2525E 5.3.5, Figure 12)', () => {
        const clover = 'm221 480c0 115 170 115 170 0 115 0 115-170 0-170 0-115-170-115-170 0-115 0-115 170 0 170z';
        const invalid = (sidc: string, options = {}) => {
            const r = renderSymbol(sidc, options);
            expect(r.invalid, sidc).toBe(true);
            expect(r.width, sidc).toBeGreaterThan(0);
            expect(r.problems.length, sidc).toBeGreaterThan(0);
            expect(r.svg).toContain(clover);
            expect(r.svg).toContain('d="m321.6 345.4'); // Figure 12's inverted question mark
            return r;
        };
        const malformed = invalid('nonsense');
        expect(malformed.svg).toContain('fill="rgb(255,255,128)"'); // Table XV unknown, light
        expect(malformed.anchor.x).toBeCloseTo(malformed.octagon.x + malformed.octagon.width / 2, 0);
        invalid('1303100000121100'); // a numeric code of the wrong length
        invalid('13031000001211000000000000000Z'); // stray character
        invalid(code({standardIdentity: '3', symbolSet: '99', entityCode: '000000'})); // no symbol set 99
        expect(invalid(code({standardIdentity: '6', symbolSet: '10', entityCode: '999999'})).problems).toContain('entity 999999 is not in symbol set 10');
        expect(invalid('SFGPUCI---*****').problems).toContain("a 2525C letter code: call use2525C(), in @zaes/military-symbols/2525c, to draw these");
        // Monochrome and unfilled, as for any frame; the size asked; amplifiers reported, not drawn.
        expect(invalid('nonsense', {monochrome: '#123456'}).svg).not.toContain('rgb(255,255,128)');
        expect(invalid('nonsense', {unfilled: true}).svg).toContain('stroke="rgb(255,255,0)"');
        expect(invalid('nonsense', {size: 100}).octagon.height).toBeCloseTo(100, 1);
        expect(invalid('nonsense', {amplifiers: {T: 'A'}}).problems).toContain('the invalid symbol has no place for T: not drawn');
        // A defined code is not invalid, nor is one drawn by another library (METOC, a line).
        expect(renderSymbol(FRIEND_INFANTRY).invalid).toBeUndefined();
        expect(renderSymbol(code({standardIdentity: '3', symbolSet: '45', entityCode: '110100'})).invalid).toBeUndefined();
        expect(renderSymbol(code({standardIdentity: '3', symbolSet: '25', entityCode: '140100'})).invalid).toBeUndefined();
    });

    it('draws every icon and point of 2525E Change 1 that the standard gives a drawing', () => {
        const missing: string[] = [];
        const sets = new Set(['01', '02', '05', '06', '10', '11', '15', '20', '27', '30', '35', '36', '40', '50', '60', '25']);
        for (const e of listEntities()) {
            if (!sets.has(e.symbolSet) || (e.kind !== 'icon' && e.kind !== 'point')) continue;
            for (const standardIdentity of ['1', '3', '4', '6']) {
                const r = renderSymbol(code({standardIdentity, symbolSet: e.symbolSet, entityCode: e.code}));
                if (r.problems.length) missing.push(`${e.symbolSet} ${e.code} ${e.name} [${standardIdentity}]: ${r.problems.join('; ')}`);
            }
        }
        // The standard has no plate for these four (see the catalog report).
        const noPlate = ['10 121304', '15 240000', '15 250000', '60 170100'];
        expect(missing.filter((m) => !noPlate.some((p) => m.startsWith(p)))).toEqual([]);
    });

    it('sets the text of APP-6(E) text icons bold where their plates do (SAT, DRUG, RAID, NET, II, DPRE, TNG, RES)', () => {
        const text = (version: string, key: string, options = {}) => /<text[^>]*>[A-Z]+<\/text>/.exec(renderSymbol(code({version, standardIdentity: '3', symbolSet: key.slice(0, 2), entityCode: key.slice(2)}), options).svg)?.[0] ?? '';
        for (const key of ['05110600', '40110105', '40131100', '64180000', '10161900', '20111901', '20111902', '20120801']) expect(text('16', key), key).toContain('font-weight="bold"');
        // The plates' regular ones stay regular.
        for (const key of ['60111100', '27120102', '27120103']) expect(text('16', key), key).not.toContain('font-weight');
        // A 2525D code drawn with 2525E's drawings keeps the building block's own RES.
        expect(text('11', '20120801', {standard: '2525E'})).not.toContain('font-weight');
    });

    it('draws NATO Supply Class II at the size of Class I and baseline in every frame family (APP-6(E) Table 3-2 draws I, II and IV alike)', () => {
        const text = (entityCode: string, standardIdentity: string) => /<text[^>]*font-size="([\d.]+)"[^>]*y="([\d.]+)"[^>]*>(I+)<\/text>/.exec(renderSymbol(code({version: '16', standardIdentity, symbolSet: '10', entityCode})).svg);
        for (const si of ['1', '3', '4', '6']) {
            const one = text('161800', si)!, two = text('161900', si)!;
            expect([two[1], two[2], two[3]], si).toEqual([one[1], one[2], 'II']);
        }
        expect(text('161900', '3')![1]).toBe('120');
        expect(renderSymbol(code({version: '16', standardIdentity: '3', symbolSet: '10', entityCode: '161900'})).svg).toContain('font-weight="bold"');
    });

    it('draws every icon APP-6(E) adds for an APP-6(E) code, and none for any other standard', () => {
        const app6e = '01120700 05110600 10110501 10130301 10140104 10161900 10162200 10165800 15112100 20111901 20111902 20120801 20120802 27120101 27120102 27120103 40110103 40110105 40131100 40180300 60111100 60120100 64130100 64130200 64140000 64140100 64140300 64140400 64140500 64140600 64150000 64150100 64150200 64160000 64160100 64160200 64170000 64170100 64170200 64170300 64170301 64170302 64170303 64170304 64170305 64170306 64170307 64170400 64170500 64170600 64170700 64170800 64180000'.split(' ');
        expect(app6e).toHaveLength(53);
        for (const key of app6e)
            for (const version of ['14', '16'])
                for (const standardIdentity of ['1', '3', '4', '6']) {
                    const r = renderSymbol(code({version, standardIdentity, symbolSet: key.slice(0, 2), entityCode: key.slice(2)}));
                    expect(r.problems, `${key} v${version} [${standardIdentity}]`).toEqual([]);
                    expect(r.invalid).toBeUndefined();
                }
        // A 2525E or 2525D code naming one names nothing its standard defines (5.3.5).
        for (const version of ['15', '11']) {
            const r = renderSymbol(code({version, standardIdentity: '3', symbolSet: '64', entityCode: '170100'}));
            expect(r.invalid, version).toBe(true);
        }
        expect(renderSymbol(code({version: '15', standardIdentity: '3', symbolSet: '60', entityCode: '120100'})).invalid).toBe(true);
        // Reconnaissance Armoured (CBRN) is CBRN Reconnaissance in the armour oval, per frame family.
        const recon = (standardIdentity: string, entityCode: string) => renderSymbol(code({version: '16', standardIdentity, symbolSet: '10', entityCode})).svg;
        for (const si of ['1', '3', '4', '6']) expect(recon(si, '140104')).toContain(recon(si, '140103').match(/<line[^>]*\/>/)![0]);
    });
});

/** Placement problems only: these tests write placeholders, which Table VI's formats refuse. */
const placement = (p: string) => !p.startsWith('field ');

describe('amplifiers', () => {
    const textOf = (svg: string) => [...svg.matchAll(/<text[^>]*fill="(?!none)[^"]*"[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
    const anchorOf = (svg: string, text: string) => new RegExp(`text-anchor="([a-z]+)"[^>]*>${text}<`).exec(svg)?.[1];

    it('places a land unit\'s fields as Figure E-3 shows: W, X Y, V AD AE, C T, Z left; F AS, G AQ, H AF, M, J K L P right', () => {
        const r = renderSymbol(FRIEND_INFANTRY, {amplifiers: {T: '1-66', W: '121200Z', F: '+', G: 'NOTE', H: 'MORE', M: '3BDE', Y: 'GRID', X: 'ALT'}});
        expect(r.problems.filter(placement)).toEqual([]);
        expect(textOf(r.svg)).toEqual(expect.arrayContaining(['121200Z', 'ALT GRID', '1-66', '+', 'NOTE', 'MORE', '3BDE']));
        expect(anchorOf(r.svg, '1-66')).toBe('end'); // left column, right-aligned against the frame
        expect(anchorOf(r.svg, 'NOTE')).toBe('start');
        // The output grows to hold the text on both sides.
        expect(r.width).toBeGreaterThan(renderSymbol(FRIEND_INFANTRY).width * 1.5);
    });

    it('writes AS from positions 28–30 unless given', () => {
        const usa = formatNumericSidc({standardIdentity: '3', symbolSet: '10', entityCode: '121100', country: '840'});
        expect(textOf(renderSymbol(usa).svg)).toContain('USA');
        expect(textOf(renderSymbol(usa, {amplifiers: {AS: 'GBR'}}).svg)).toContain('GBR');
        expect(textOf(renderSymbol(usa, {countryFromCode: false}).svg)).not.toContain('USA');
        expect(renderSymbol(formatNumericSidc({standardIdentity: '3', symbolSet: '10', entityCode: '121100', country: '999'})).problems).toContain('country 999 (positions 28–30) is not a GENC code');
    });

    it('takes X (altitude/depth) up to the 16 characters of Table VI', () => {
        const r = renderSymbol(FRIEND_INFANTRY, {amplifiers: {X: '999999 FT AMSL+'}});
        expect(r.svg).toContain('999999 FT AMSL+');
        expect(r.problems.some((p) => p.includes('longer than'))).toBe(false);
    });

    it('cuts a field to its Table VI length and says so', () => {
        const r = renderSymbol(FRIEND_INFANTRY, {amplifiers: {G: 'X'.repeat(25)}});
        expect(textOf(r.svg)).toContain('X'.repeat(20));
        expect(r.problems).toEqual(['field G is longer than Table VI\'s 20 characters; cut']);
    });

    it('writes C over an air frame (Figure D-3) and an engagement bar on top', () => {
        const air = code({standardIdentity: '6', symbolSet: '01', entityCode: '110100'});
        const r = renderSymbol(air, {amplifiers: {C: '4', AO: 'A:ENG-M', T: 'TN:13579'}});
        expect(textOf(r.svg)).toEqual(expect.arrayContaining(['4', 'A:ENG-M', 'TN:13579']));
        expect(r.svg).toContain('fill="rgb(255,128,128)" stroke="#000000" stroke-width="4"'); // the bar takes the symbol's fill
        expect(renderSymbol(air, {amplifiers: {AO: 'A:ENG-M'}, engagementColor: 'rgb(255,0,0)'}).svg).toContain('fill="rgb(255,0,0)"');
    });

    it('draws direction of movement: from below a land frame, from the center otherwise', () => {
        const land = renderSymbol(FRIEND_INFANTRY, {amplifiers: {Q: 90}});
        const plain = renderSymbol(FRIEND_INFANTRY);
        expect(land.height).toBeGreaterThan(plain.height); // the stem goes down below the frame
        expect(land.svg).toContain('<polygon');
        const sea = renderSymbol(code({standardIdentity: '3', symbolSet: '30', entityCode: '120100'}), {amplifiers: {Q: 0}});
        expect(sea.height).toBeGreaterThan(renderSymbol(code({standardIdentity: '3', symbolSet: '30', entityCode: '120100'})).height);
    });

    it('draws a speed leader of the given length', () => {
        const r = renderSymbol(code({standardIdentity: '6', symbolSet: '01', entityCode: '110100'}), {size: 50, amplifiers: {AJ: {direction: 45, length: 60}}});
        expect(r.width).toBeGreaterThan(60);
    });

    it('writes a special C2 headquarters name inside the frame', () => {
        expect(textOf(renderSymbol(FRIEND_INFANTRY, {amplifiers: {AA: 'PACOM'}}).svg)).toContain('PACOM');
    });

    it('escapes text and gives it a halo when asked', () => {
        const r = renderSymbol(FRIEND_INFANTRY, {amplifiers: {H: '<A&B>'}, textHalo: 2});
        expect(r.svg).toContain('&lt;A&amp;B&gt;');
        expect(r.svg).toMatch(/<text[^>]*fill="none" stroke="#ffffff"/);
    });
});

describe('set-25 points', () => {
    const textOf = (svg: string) => [...svg.matchAll(/<text[^>]*fill="(?!none)[^"]*"[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
    const point = (code: string, standardIdentity = '3') => formatNumericSidc({standardIdentity, symbolSet: '25', entityCode: code});

    it('places fields where the Appendix L template does (Action Point: H above, W and W1 left, T and N right, H1 inside)', () => {
        const r = renderSymbol(point('130100'), {amplifiers: {H: 'HH', W: 'WW', W1: 'W1W1', T: 'TT', H1: 'H1H', N: 'NN'}});
        expect(r.problems.filter(placement)).toEqual([]);
        const at = (text: string) => {
            const m = new RegExp(`x="([0-9.-]+)" y="([0-9.-]+)"[^>]*text-anchor="([a-z]+)"[^>]*fill="#000000"[^>]*>${text}<`).exec(r.svg);
            return m ? {x: Number(m[1]), y: Number(m[2]), anchor: m[3]} : undefined;
        };
        const [h, w, t, h1] = [at('HH'), at('WW'), at('TT'), at('H1H')];
        expect(h && w && t && h1).toBeTruthy();
        expect(h!.y).toBeLessThan(h1!.y); // H above the drawing, H1 inside it
        expect(w!.anchor).toBe('end');
        expect(t!.anchor).toBe('start');
        expect(w!.x).toBeLessThan(t!.x);
    });

    it('writes ENY for N on a hostile control measure whose template has N', () => {
        expect(textOf(renderSymbol(point('130100', '6')).svg)).toContain('ENY');
        expect(textOf(renderSymbol(point('130100', '3')).svg)).not.toContain('ENY');
    });

    it('says when a field has no place on the template', () => {
        expect(renderSymbol(point('131900'), {amplifiers: {W: 'X'}}).problems).toEqual(["this control measure's template has no place for W: not drawn"]);
        // A template with no fields at all (Combat Air Patrol: a letter between two bars) takes none.
        expect(renderSymbol(point('180700'), {amplifiers: {T: 'X'}}).problems).toEqual(["this control measure's template has no place for T: not drawn"]);
    });

    it('places fields on templates the standard prints as images, as measured by hand', () => {
        // Control Point: the pin's six fields.
        const all = {H: 'HH', W: 'WW', W1: 'W1W1', T: 'TT', T1: 'T1T1', N: 'NN'};
        expect(renderSymbol(point('132200'), {amplifiers: all}).problems.filter(placement)).toEqual([]);
        // Target Handover: T right of the star's upper arm.
        expect(textOf(renderSymbol(point('132000'), {amplifiers: {T: '12467'}}).svg)).toContain('12467');
    });

    it('writes Key Terrain\'s T beside its K, in the K\'s own text, as its template does', () => {
        const r = renderSymbol(point('132100'), {amplifiers: {T: '7'}});
        expect(r.problems).toEqual([]);
        const k = /<text[^>]*y="(\d+)"[^>]*>K</.exec(r.svg)!;
        const t = /<text x="([\d.]+)" y="([\d.]+)"[^>]*font-weight="bold"[^>]*fill="#800080"[^>]*>7</.exec(r.svg)!;
        expect(t).not.toBeNull();
        // On the K's baseline (219 in its group, moved 196), starting right of it.
        expect(Number(t[2])).toBeCloseTo(Number(k[1]) + 196, 0);
        expect(Number(t[1])).toBeGreaterThan(300);
    });

    it('draws the mission tasks at the plates\' weight and Defeat at its size beside Destroy', () => {
        const destroy = renderSymbol(point('340900'), {size: 100});
        const defeat = renderSymbol(point('344300'), {size: 100});
        expect(defeat.width / destroy.width).toBeGreaterThan(0.75);
        expect(Math.max(...[...destroy.svg.matchAll(/stroke-width="([\d.]+)"/g)].map((m) => Number(m[1])))).toBeLessThan(6);
    });

    it('draws a point at its plate\'s line weight, thickened to 1.5 px where that is thinner', () => {
        const heaviest = (svg: string) => Math.max(...[...svg.matchAll(/stroke-width="([\d.]+)"/g)].map((m) => Number(m[1])));
        const px = 50 / 244.85; // part units to pixels at size 50
        // Target Reference Point: the plate's cross is 1.43% of its width (350 units), the building block's 7.1%.
        const plate = renderSymbol(point('160300'), {size: 50, minLineWidth: 0});
        expect(heaviest(plate.svg) / 350).toBeCloseTo(0.0143, 3);
        expect(heaviest(renderSymbol(point('160300'), {size: 50}).svg) * px).toBeCloseTo(1.5, 1);
        // Large enough, the plate's weight stands.
        expect(heaviest(renderSymbol(point('160300'), {size: 400}).svg)).toBeCloseTo(heaviest(plate.svg), 1);
    });
});

describe('symbolImageProvider', () => {
    it('answers a SIDC and size with an SVG image at that size', async () => {
        const {symbolImageProvider} = await import('@zaes/military-symbols');
        const provide = symbolImageProvider();
        const image = provide({sidc: FRIEND_INFANTRY, sizePx: 25});
        expect(image?.sizePx).toBe(25);
        expect(image?.src).toMatch(/^data:image\/svg\+xml;charset=utf-8,%3Csvg/);
        expect(provide({sidc: 'nonsense', sizePx: 25})).toBeUndefined();
    });
});
