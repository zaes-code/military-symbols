import {formatNumericSidc} from '@zaes/sidc';
import {renderSymbol} from '@zaes/military-symbols';

const HQ = formatNumericSidc({standardIdentity: '3', symbolSet: '10', hqTfDummy: '2', entityCode: '121100'});

describe('hqStaffLength', () => {
    it('draws the staff that many octagon heights below the frame, moves the anchor, and says it is off-standard', () => {
        const size = 100;
        const standard = renderSymbol(HQ, {size});
        const short = renderSymbol(HQ, {size, hqStaffLength: 0.5});
        expect(standard.problems).toEqual([]);
        expect(short.problems).toEqual(['headquarters staff 0.5x the standard length of one octagon height (5.3.7.1)']);
        // The octagon is `size` tall: half a staff is half an octagon shorter.
        const drop = (r: typeof standard) => r.anchor.y - r.octagon.y;
        expect(drop(standard) - drop(short)).toBeCloseTo(size / 2, 0);
        expect(short.height).toBeLessThan(standard.height);
        expect(drop(renderSymbol(HQ, {size, hqStaffLength: 2})) - drop(standard)).toBeCloseTo(size, 0);
    });

    it('refuses a length out of range and draws the standard one', () => {
        const r = renderSymbol(HQ, {hqStaffLength: 0});
        expect(r.problems.join()).toMatch(/hqStaffLength 0 is not from 0.25 to 3/);
        expect(r.anchor).toEqual(renderSymbol(HQ).anchor);
    });
});
