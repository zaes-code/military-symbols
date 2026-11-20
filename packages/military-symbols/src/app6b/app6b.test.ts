import {renderSymbol} from '@zaes/military-symbols';
import {use2525B} from '@zaes/military-symbols/2525b';
import {GLYPHS_2525C} from '@zaes/military-symbols/2525c';
import {APP6B_POINTS, APP6B_UNIT_EQUIVALENTS, app6bName, translateAPP6B, useAPP6B} from '@zaes/military-symbols/app6b';

beforeAll(() => useAPP6B());

const A = {letterStandard: 'APP-6B'} as const;
const B = {letterStandard: '2525B'} as const;

describe('APP-6(B) letter codes', () => {
    it("draws a unit code it shares with 2525B in 2525B's frame, its icon from APP-6(B)'s plate", () => {
        const code = 'SFGPUCI----D---';
        const a = renderSymbol(code, A);
        const b = renderSymbol(code, B);
        expect(a.problems).toEqual([]);
        // The same frame; the icon is the plate's crossed lines, stroked, where 2525B's glyph is a filled outline.
        const frame = (svg: string) => svg.match(/<path[^>]*>/g)!.slice(0, 2);
        expect(frame(a.svg)).toEqual(frame(b.svg));
        expect(a.svg).not.toBe(b.svg);
        expect(app6bName(code)).toBe('INFANTRY');
    });

    it('frames assumed friend, suspect and pending in black and white dots (0210.a(1), Figure 2), not 2525B', () => {
        // The outline drawn white with its black dots over it; planned is dashed (Figure 4).
        const dots = (key: string) => / d="([^"]+)"/.exec(GLYPHS_2525C[`${key}u`][4])![1];
        for (const [code, line] of [['SAGPUCI--------', 'g804'], ['SSGPUCI--------', 'g807'], ['SPGPUCI--------', 'g801'], ['SSUP-----------', 'g829']] as const) {
            expect(renderSymbol(code, A).svg, code).toContain(dots(line));
            expect(renderSymbol(code, A).svg, code).toContain('fill="#FFFFFF"');
            expect(renderSymbol(`${code.slice(0, 3)}A${code.slice(4)}`, A).svg, code).not.toContain(dots(line));
            // 2525B's own document is not among the standards read: its solid outline is kept.
            expect(renderSymbol(code, B).svg, code).not.toContain(dots(line));
        }
    });

    it('draws its own code for a 2525B symbol as that symbol (SOF naval SEAL)', () => {
        expect(translateAPP6B('SFFPSNS--------').code).toBe('SFFPNS---------');
        const r = renderSymbol('SFFPSNS--------', A);
        expect(r.problems).toEqual([]);
        expect(r.svg).toMatch(/>SEAL</);
    });

    it('draws its point graphics as the 2525B point (Waypoint, G*C*OXWP)', () => {
        expect(translateAPP6B('GFCPOXWP-------').code).toBe('GFGPGPWP-------');
        const r = renderSymbol('GFCPOXWP-------', A);
        expect(r.problems).toEqual([]);
        expect(r.svg).toBe(renderSymbol('GFGPGPWP-------', B).svg);
    });

    it('says a line or area graphic is not drawn here, and a code APP-6(B) lacks is not APP-6(B)', () => {
        expect(renderSymbol('GFCPMGLP-------', A).problems.some((p) => /not an APP-6\(B\) point graphic/.test(p))).toBe(true);
        expect(renderSymbol('SFAPMFQA-------', A).problems).toContain('SFAPMFQA-- is not an APP-6(B) symbol: drawn as 2525B draws it');
    });

    it('every point and equivalent draws without a problem', () => {
        use2525B();
        for (const k of Object.keys(APP6B_POINTS)) {
            const code = `${k[0]}F${k[1]}P${k.slice(2)}-----`;
            const r = renderSymbol(code, A);
            expect(r.svg, code).not.toBe('');
            expect(r.problems, code).toEqual([]);
        }
        for (const k of Object.keys(APP6B_UNIT_EQUIVALENTS)) {
            const code = `${k[0]}F${k[1]}P${k.slice(2)}-----`;
            expect(renderSymbol(code, A).problems, code).toEqual([]);
        }
    });

    it("draws its own drawings where they differ from 2525B's: a ship's letters, an unframed mine, a point's abbreviation beside the pin", () => {
        // Passenger ship: APP-6(B) letters it P (2525B: PA).
        expect(renderSymbol('SFSPXMP--------', A).svg).toMatch(/>P</);
        // Sea mine: no frame, the mine filled in the identity color.
        const mine = renderSymbol('SHUPWM---------', A);
        expect(mine.problems).toEqual([]);
        expect(mine.svg).toMatch(/fill="rgb\(255,128,128\)"/);
        expect(mine.svg).not.toBe(renderSymbol('SHUPWM---------', B).svg);
        // Casualty collection point: CCP beside the pin, no example number.
        const ccp = renderSymbol('GFCPSPY--------', A);
        expect(ccp.svg).toMatch(/>CCP</);
        expect(ccp.svg).not.toMatch(/>3</);
        // A unit only APP-6(B) defines: tactical air control party.
        expect(renderSymbol('SFGPUCVUTP-----', A).svg).toMatch(/>TACP</);
    });

    it('reads a graphic ending in X (2525C Table B-I: control markings) with no problem, and the map takes it', async () => {
        const {parseSidc} = await import('@zaes/sidc');
        expect(parseSidc('GFCPSPA-------X').problems).toEqual([]);
        expect(renderSymbol('GFCPSPA-------X', A).problems).toEqual([]);
        const {isMilitarySidc, militaryImage} = await import('@zaes/military-symbols/map');
        expect(isMilitarySidc('GFCPSPA-------X')).toBe(true);
        // A saved symbol keeps the letter standard it was placed as.
        expect(militaryImage({name: 'GFCPSPA-------X', letterStandard: 'APP-6B'})?.svg).toMatch(/>AXP</);
    });
});
