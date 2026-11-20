import {renderSymbol} from '@zaes/military-symbols';
import {use2525B, GLYPHS_2525B, ICONS_2525B, POINTS_2525B} from '@zaes/military-symbols/2525b';
import {GLYPHS_2525C} from '@zaes/military-symbols/2525c';

beforeAll(() => use2525B());

const B = {letterStandard: '2525B'} as const;

describe('2525B letter codes', () => {
    it('draws a code both standards share the same either way', () => {
        const code = 'SFGPUCI----D---';
        expect(renderSymbol(code, B).svg).toBe(renderSymbol(code).svg);
        expect(renderSymbol(code, B).problems).toEqual([]);
    });

    it("draws 2525B's own glyphs where its mappings differ: the sea mine without 2525C's colored fill", () => {
        const code = 'SHUPWM---------';
        const b = renderSymbol(code, B);
        const c = renderSymbol(code);
        expect(b.problems).toEqual([]);
        expect(b.svg).not.toBe(c.svg);
        // 2525C draws the mine's red second glyph; 2525B has none.
        expect(c.svg).toMatch(/#FF0000/i);
        expect(b.svg).not.toMatch(/#FF0000/i);
    });

    it("draws 2525B's own point glyphs (Destroy)", () => {
        const b = renderSymbol('GFTPD----------', B);
        const c = renderSymbol('GFTPD----------');
        expect(b.problems).toEqual([]);
        expect(b.svg).not.toBe(c.svg);
    });

    it('draws a code only 2525B has (Submarine Station)', () => {
        const r = renderSymbol('SFUPSS---------', B);
        expect(r.svg).not.toBe('');
        expect(r.problems.some((p) => /not a 2525B symbol/.test(p))).toBe(false);
    });

    it('draws a code 2525C added as 2525C does, and says it is not 2525B', () => {
        const r = renderSymbol('SFUPWMA--------', B);
        expect(r.svg).toBe(renderSymbol('SFUPWMA--------').svg);
        expect(r.problems).toContain('SFUPWMA--- is not a 2525B symbol: drawn as 2525C draws it');
    });

    /** The start of a glyph's path data, to tell whether a drawing holds it. */
    const pathOf = (key: string) => /\sd="([^"]{20})/.exec(GLYPHS_2525C[key][4])![1];

    it('says so for a code 2525B Change 2 does not define, though its font mappings draw it', () => {
        for (const code of ['OFOPB----------', 'EFFPID---------', 'GFTPG---------X']) {
            expect(renderSymbol(code, B).problems, code).toContain(`${code.slice(0, 10)} is not a 2525B symbol: drawn as 2525C draws it`);
        }
        expect(renderSymbol('OFOPA----------', B).problems).toEqual([]);
    });

    it('draws its sea mines, decoy and diver with no frame ("Framed: UF"), 2525C its mines in the outline frame', () => {
        const subsurface = pathOf('g832');
        for (const code of ['SFUPWM---------', 'SHUPWMMD-------', 'SFUPWDM--------', 'SFUPND---------']) {
            expect(renderSymbol(code, B).svg, code).not.toContain(subsurface);
        }
        expect(renderSymbol('SFUPWM---------').svg).toContain(subsurface);
        expect(renderSymbol('SFUPS----------', B).svg).toContain(subsurface);
    });

    it('draws its space frames as its air frames, without the black top 2525C added', () => {
        expect(renderSymbol('SFPP-----------', B).svg).toBe(renderSymbol('SFAP-----------', B).svg);
        expect(renderSymbol('SFPP-----------').svg).not.toBe(renderSymbol('SFAP-----------').svg);
    });

    it('draws the installation indicator only with H in position 11 (field AC)', () => {
        expect(renderSymbol('SFGPIR---------', B).svg).not.toBe(renderSymbol('SFGPIR----H----', B).svg);
        expect(renderSymbol('SFGPIR----H----', B).svg).toBe(renderSymbol('SFGPIR----H----').svg);
        expect(renderSymbol('SFGPIR---------').svg).toBe(renderSymbol('SFGPIR----H----').svg);
    });

    it("draws what 2525B's and 2525C's plates draw where the fonts differ", () => {
        for (const std of [{}, B]) {
            // The signal's diagonal under OPS in every frame family, not the unknown frame's alone.
            expect(renderSymbol('SFGPUUSO-------', std).svg).toContain(pathOf('g1560'));
            expect(renderSymbol('SHGPUUSO-------', std).svg).toContain(pathOf('g1562'));
            // Release events filled light yellow and named; the pull-up point's PUP.
            expect(renderSymbol('GFMPNEB-------X', std).svg).toMatch(/#FFFF80[\s\S]*>BIO</);
            expect(renderSymbol('GFMPNEC-------X', std).svg).toMatch(/>CML</);
            expect(renderSymbol('GFGPAPU-------X', std).svg).toMatch(/>PUP</);
            expect(renderSymbol('SFAPMFPM-------', std).svg).toMatch(/>MCM</);
        }
    });

    it('shows uncertainty with question marks (5.3.1.1, Tables I and II), not the black and white outline of 2525C', () => {
        // Assumed friend and suspect: "?" in field E, beside the frame's upper right; exercise assumed friend "X?".
        expect(renderSymbol('SAGPUCI--------', B).svg).toMatch(/>\?<\/text>/);
        expect(renderSymbol('SSGPUCI--------', B).svg).toMatch(/>\?<\/text>/);
        expect(renderSymbol('SMGPUCI--------', B).svg).toMatch(/>X\?<\/text>/);
        expect(renderSymbol('SFGPUCI--------', B).svg).not.toMatch(/\?<\/text>/);
        expect(renderSymbol('SAGPUCI--------').svg).not.toMatch(/\?<\/text>/);
        // Pending: a "?" centered in a frame with no icon.
        expect(renderSymbol('SPGP-----------', B).svg).toMatch(/>\?<\/text>/);
        expect(renderSymbol('SUGP-----------', B).svg).not.toMatch(/>\?<\/text>/);
        // Pending with an icon: the "?" in field E, so it is not read as unknown.
        expect(renderSymbol('SPGPUCI--------', B).svg).toMatch(/>\?<\/text>/);
        expect(renderSymbol('SUGPUCI--------', B).svg).not.toMatch(/>\?<\/text>/);
    });

    it('draws the unknown battle dimension as Table I does: the quatrefoil, the identity written in it, U beside it', () => {
        const letters = (code: string) => [...renderSymbol(code, B).svg.matchAll(/>([^<>]+)<\/text>/g)].map((m) => m[1]);
        expect(letters('SFZP-----------')).toEqual(expect.arrayContaining(['F', 'U']));
        expect(letters('SAZP-----------')).toEqual(expect.arrayContaining(['?F', 'U']));
        expect(letters('SSZP-----------')).toEqual(expect.arrayContaining(['?H', 'U']));
        expect(letters('SGZP-----------')).toEqual(expect.arrayContaining(['?', 'XU']));
        // Every identity in the unknown frame: the friend's is the unknown's shape in the friend's color.
        const shape = (code: string) => renderSymbol(code, B).svg.match(/ d="([^"]{30})/)![1];
        expect(shape('SFZP-----------')).toBe(shape('SUZP-----------'));
        expect(renderSymbol('SFZP-----------').svg).not.toMatch(/>U<\/text>/);
    });

    it('every 2525B row draws with a glyph it has', () => {
        for (const [key, row] of Object.entries(ICONS_2525B)) {
            for (const g of [row[0], row[1], row[2], row[3], row[5]]) if (g) expect(GLYPHS_2525B[`g${g}`] ?? GLYPHS_2525C[`g${g}`], `${key} g${g}`).toBeDefined();
        }
        for (const key of Object.keys(POINTS_2525B)) {
            const code = `${key[0]}F${key[1]}P${key.slice(2)}-----`;
            const r = renderSymbol(code, B);
            expect(r.svg, code).not.toBe('');
        }
    });
});
