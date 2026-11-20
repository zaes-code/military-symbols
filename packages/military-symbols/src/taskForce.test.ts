import {formatNumericSidc} from '@zaes/sidc';
import {renderSymbol} from '@zaes/military-symbols';
import {PARTS_2525E} from './parts/parts2525e.js';

const ECHELONS = ['11', '12', '13', '14', '15', '16', '17', '18', '21', '22', '23', '24', '25', '26'];
// The identity drawn and the family key its marks are drawn with.
const FAMILIES: [string, string][] = [['1', '1'], ['3', '3'], ['4', '4'], ['6', '6']];

/** The task force bracket in a drawing: a polyline up one side, across and down the other. */
function bracket(svg: string): {left: number; right: number; top: number; feet: [number, number]} | undefined {
    for (const [, points] of svg.matchAll(/<polyline fill="none" points="([^"]*)"(?![^>]*dasharray)[^>]*>/g)) {
        const v = points.trim().split(/[\s,]+/).map(Number);
        if (v.length === 8 && v[0] === v[2] && v[4] === v[6] && v[3] === v[5] && v[3] < v[1] && v[3] < v[7])
            return {left: v[0], right: v[4], top: v[3], feet: [v[1], v[7]]};
    }
    return undefined;
}

describe('the task force amplifier holds the echelon (2525E Figure 13, Figure E-3 B/D; FM 1-02.2 Table 2-4)', () => {
    it('grows the bracket around every echelon, for every frame family, with a headquarters and a feint/dummy', () => {
        for (const [standardIdentity, key] of FAMILIES)
            for (const hqTfDummy of ['4', '5', '6', '7'])
                for (const amplifyingDescriptor of ECHELONS) {
                    const sidc = formatNumericSidc({standardIdentity, symbolSet: '10', hqTfDummy, amplifyingDescriptor, entityCode: '121100'});
                    const r = renderSymbol(sidc);
                    expect(r.problems, sidc).toEqual([]);
                    const b = bracket(r.svg);
                    expect(b, sidc).toBeDefined();
                    const [x, y, w] = PARTS_2525E[key + amplifyingDescriptor];
                    // Inside the bracket's line (5 wide), not across it.
                    const where = `${sidc}: echelon ${x}-${x + w} from ${y}, bracket ${b!.left}-${b!.right} from ${b!.top}`;
                    expect(b!.left + 2.5, where).toBeLessThan(x);
                    expect(b!.right - 2.5, where).toBeGreaterThan(x + w);
                    expect(b!.top + 2.5, where).toBeLessThan(y);
                }
    });

    it('keeps the legs meeting the frame', () => {
        const legs = (standardIdentity: string, amplifyingDescriptor: string) =>
            bracket(renderSymbol(formatNumericSidc({standardIdentity, symbolSet: '10', hqTfDummy: '4', amplifyingDescriptor, entityCode: '121100'})).svg)!;
        // Friend and neutral: flat tops, where the building blocks' bracket stands.
        expect(legs('3', '25').feet).toEqual([272.3, 272.3]);
        expect(legs('4', '25').feet).toEqual([272.8, 272.8]);
        // Hostile: the diamond's sides fall at 45 degrees from its top at (306, 222).
        const h = legs('6', '25');
        expect(h.feet[0]).toBeCloseTo(222 + (306 - h.left) - 0.5, 0);
        expect(h.feet[1]).toBeCloseTo(222 + (h.right - 306) - 0.5, 0);
    });

    it('leaves a task force with no echelon, and an echelon with no task force, as they were', () => {
        const svg = (hqTfDummy: string, amplifyingDescriptor: string) =>
            renderSymbol(formatNumericSidc({standardIdentity: '3', symbolSet: '10', hqTfDummy, amplifyingDescriptor, entityCode: '121100'})).svg;
        expect(bracket(svg('4', '00'))).toEqual({left: 250.5, right: 356.5, top: 223.5, feet: [272.3, 272.3]});
        expect(svg('0', '16')).not.toContain('<polyline');
    });

    it('lifts the feint/dummy amplifier clear of a grown bracket', () => {
        const r = renderSymbol(formatNumericSidc({standardIdentity: '3', symbolSet: '10', hqTfDummy: '5', amplifyingDescriptor: '25', entityCode: '121100'}));
        expect(r.svg).toMatch(/<g transform="translate\(0,-[\d.]+\)">/);
        expect(renderSymbol(formatNumericSidc({standardIdentity: '3', symbolSet: '10', hqTfDummy: '5', amplifyingDescriptor: '00', entityCode: '121100'})).svg).not.toContain('translate(0,-');
    });
});
