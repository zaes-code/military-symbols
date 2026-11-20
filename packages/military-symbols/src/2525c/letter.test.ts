import {convert2525C, C_TO_D} from '@zaes/sidc/2525c';
import {renderSymbol} from '@zaes/military-symbols';
import {GLYPHS_2525C, ICONS_2525C, POINTS_2525C, use2525C} from '@zaes/military-symbols/2525c';

/** A glyph's path data, to find it in a drawn symbol. */
const path = (key: string) => / d="([^"]+)"/.exec(GLYPHS_2525C[key][4])![1];
const friend = (key: string) => `${key[0]}F${key[1]}P${key.slice(2)}-----`;

describe('2525C', () => {
    it('says how to load letter codes until use2525C() is called', async () => {
        vi.resetModules();
        const fresh = await import('@zaes/military-symbols');
        const r = fresh.renderSymbol('SFGPUCI----E---');
        expect(r.problems.some((p) => p.includes('use2525C()'))).toBe(true);
    });

    it("draws a letter code with 2525C's own frame, fill and icon", () => {
        use2525C();
        const r = renderSymbol('SFGPUCI----E---');
        expect(r.problems).toEqual([]);
        const [, friendIcon] = ICONS_2525C['SGUCI---'];
        expect(r.svg).toContain(path('g803')); // the friend land fill
        expect(r.svg).toContain(path('g804')); // its outline
        expect(r.svg).toContain(path(`g${friendIcon}`));
        const converted = convert2525C('SFGPUCI----E---');
        if (!converted.ok) throw new Error('conversion failed');
        expect(r.svg).not.toEqual(renderSymbol(converted.sidc).svg);
    });

    it('takes the frame of the identity group and the dimension (2525C Table A-I)', () => {
        use2525C();
        expect(renderSymbol('SHGPUCI--------').svg).toContain(path('g807'));
        expect(renderSymbol('SNAPMF---------').svg).toContain(path('g823'));
        expect(renderSymbol('SUUPS----------').svg).toContain(path('g838'));
        expect(renderSymbol('SFGPEVAT-------').svg).toContain(path('g813')); // equipment: round
        expect(renderSymbol('IFGPSRE--------').svg).toContain(path('g813')); // ground signals intelligence
        // Joker and faker take the friend frame, filled hostile.
        expect(renderSymbol('SJGPUCI--------').svg).toContain(path('g804'));
    });

    it('dashes the frame of a planned symbol, whatever the identity (5.3.1.4, Table III), on a white outline', () => {
        use2525C();
        for (const id of 'FAHSPUNG') {
            const svg = renderSymbol(`S${id}GAUCI--------`).svg;
            const base = id === 'F' || id === 'A' ? 803 : id === 'N' ? 809 : id === 'H' || id === 'S' ? 806 : 800;
            // The planned dashes over the solid outline drawn white: white gaps, not the uncertain black and white.
            const outline = svg.split('<').find((e) => e.includes(` d="${path(`g${base + 1}`)}"`));
            expect(outline).toContain('fill="#FFFFFF"');
            expect(svg).toContain(path(`g${base + 2}`));
            expect(svg).not.toContain(path(`g${base + 1}u`));
        }
    });

    it('frames pending, assumed friend and suspect in alternating black and white dashes (Tables I, II)', () => {
        use2525C();
        // The outline drawn white, its black dashes over it, in every dimension the tables draw.
        const white = (key: string) => `<path fill="#FFFFFF"${GLYPHS_2525C[key][4].slice(5)}`;
        const cases: [string, string][] = [
            ['SAGPUCI--------', 'g804'], // assumed friend, land unit
            ['SSGPUCI----E---', 'g807'], // suspect, land unit (the plate check's case)
            ['SPGPUCI--------', 'g801'], // pending, land unit
            ['SAGPEVAT-------', 'g813'], // equipment
            ['SSAPMF---------', 'g817'], // air
            ['SPPP-----------', 'g850'], // space, its black top kept
            ['SSSP-----------', 'g807'], // sea surface
            ['SAUP-----------', 'g832'], // subsurface
            ['SSZP-----------', 'g807'], // unknown dimension
            ['SAFP-----------', 'g804'], // SOF
            ['SGGPUCI--------', 'g801'], // exercise pending (Table II)
            ['SMGPUCI--------', 'g804'], // exercise assumed friend (Table II)
        ];
        for (const [code, line] of cases) {
            const r = renderSymbol(code);
            expect(r.problems).toEqual([]);
            expect(r.svg, code).toContain(white(line));
            expect(r.svg, code).toContain(path(`${line}u`));
            expect(r.svg.indexOf(path(`${line}u`)), code).toBeGreaterThan(r.svg.indexOf(white(line)));
        }
        // An installation keeps its bar, solid, over the dashed outline.
        expect(renderSymbol('SSGPIMA---H----').svg).toContain(path('g807u'));
        // The dashes take the frame's color; the white stays.
        const mono = renderSymbol('SSGPUCI--------', {monochrome: '#333333'}).svg;
        expect(mono).toContain(white('g807'));
        expect(mono).toContain(`<path fill="#333333" fill-rule="evenodd" d="${path('g807u')}"/>`);
    });

    it('keeps a solid outline for certain identities, Joker and Faker, and sea mines', () => {
        use2525C();
        for (const code of ['SFGPUCI--------', 'SHGPUCI--------', 'SUGPUCI--------', 'SNGPUCI--------', 'SDGPUCI--------', 'SJGPUCI--------', 'SKGPUCI--------']) {
            const svg = renderSymbol(code).svg;
            expect(svg, code).not.toContain('fill="#FFFFFF"');
            expect(Object.keys(GLYPHS_2525C).filter((k) => k.endsWith('u')).some((k) => svg.includes(path(k))), code).toBe(false);
        }
        expect(renderSymbol('SSUPWMG--------').svg).not.toContain(path('g832u'));
    });

    it('fills the hairline gaps between the contours of a glyph (the UAV: its diagonal stops short of the wings)', () => {
        const [, , , , svg] = GLYPHS_2525C.g1418;
        // Non-zero, so the fills over the contours they join are not cut out again.
        expect(svg).not.toContain('fill-rule');
        // The three contours, then the fills between them.
        expect(svg.match(/[Mm]/g)!.length).toBeGreaterThan(3);
    });

    it('marks installations, and draws sea mines in an unfilled outline', () => {
        use2525C();
        const installation = renderSymbol('SFGPIMA---H----');
        expect(installation.problems).toEqual([]);
        expect(installation.svg).toContain('<rect');
        const mine = renderSymbol('SFUPWMG--------');
        expect(mine.svg).toContain('#FF0000');
        expect(mine.svg).not.toContain(path('g831'));
    });

    it('draws headquarters, task force, echelon and country from a letter code', () => {
        use2525C();
        const r = renderSymbol('SDGPUCI---BFUS-', {amplifiers: {T: 'A'}});
        expect(r.problems).toEqual([]);
        expect(r.anchor.y).toBeGreaterThan(r.octagon.y + r.octagon.height);
        expect(r.svg).toContain('USA');
    });

    it('draws point control measures and natural events with their 2525C glyphs', () => {
        use2525C();
        const [present, planned] = POINTS_2525C['GGGPPC--'];
        expect(renderSymbol('GFGPGPPC------X').svg).toContain(path(`p${present}`));
        expect(renderSymbol('GFGAGPPC------X').svg).toContain(path(`p${planned}`));
        const storm = Object.keys(POINTS_2525C).find((k) => k.startsWith('EN'))!;
        expect(renderSymbol(friend(storm)).problems).toEqual([]);
    });

    it('passes on what the conversion could not carry over', () => {
        use2525C();
        const r = renderSymbol('SFGPUCIQQQ-----');
        expect(r.svg).not.toBe('');
        expect(r.problems.some((p) => p.includes('UCIQQQ'))).toBe(true);
        expect(renderSymbol('SFQPUCI--------').problems.length).toBeGreaterThan(0);
    });

    it('draws every warfighting, signals intelligence, stability and emergency code of the crosswalk, nearly all its own way', () => {
        use2525C();
        let own = 0;
        const missing: string[] = [];
        for (const key of Object.keys(C_TO_D)) {
            if (!'SEOI'.includes(key[0]) || ['45', '46'].includes(C_TO_D[key][1])) continue;
            const r = renderSymbol(friend(key));
            if (!r.svg) missing.push(key);
            if (!r.problems.some((p) => p.includes('no 2525C drawing'))) own++;
        }
        expect(missing).toEqual([]);
        expect(own).toBeGreaterThan(1150);
    });
});
