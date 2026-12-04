import {describe, expect, it} from 'vitest';
import {parseLetterSidc, parseNumericSidc, parseSidc} from '@zaes/sidc';
import {convert2525C} from '@zaes/sidc/2525c';
import {describeSidc} from '@zaes/sidc/catalog';
import {readMilsymDetail, sidcFromCot, sidcToCotType} from '@zaes/sidc/cot';

const msgs = (r: {problems: readonly ({message: string} | string)[]}) => r.problems.map((p) => (typeof p === 'string' ? p : p.message)).join(' | ');

describe('per-standard reading', () => {
    it('reports contexts and the leadership amplifier 2525D does not define (2525D Tables A-II, A-VI)', () => {
        expect(msgs(parseNumericSidc('10330000001211000000'))).toMatch(/context 3/);
        expect(msgs(parseNumericSidc('10032700711100000000'))).toMatch(/amplifying descriptor 71/);
        expect(msgs(parseNumericSidc('13330000001211000000'))).not.toMatch(/context/);
    });
    it('keeps a version 10 Set C as a national extension (2525D A.5.5)', () => {
        const r = parseNumericSidc('100310000012110001011107000000');
        expect(r.ok && r.sidc.sector1Identifier).toBe('0');
        expect(r.ok && r.sidc.nationalExtension).toBe('1107000000');
        expect(msgs(r)).toMatch(/national extension/);
        expect(describeSidc('100310000012110001011107000000').sector1?.name).not.toBe('Robotic');
    });
    it('reserves APP-6(E) positions 23-27 and checks the GENC country', () => {
        const r = parseNumericSidc('160310000012110000000020000000');
        expect(r.ok && r.sidc.frameShape).toBe('0');
        expect(msgs(r)).toMatch(/reserved in APP-6\(E\)/);
        expect(msgs(parseNumericSidc('130310000012110000000000000999'))).toMatch(/GENC/);
    });
    it('reports non-string input instead of throwing', () => {
        expect(parseSidc(null as unknown as string).ok).toBe(false);
        expect(sidcToCotType(42 as unknown as string).ok).toBe(false);
    });
});

describe('2525C letter codes', () => {
    it('takes a tactical graphic’s statuses and echelon (Tables B-I, B-II)', () => {
        expect(msgs(parseLetterSidc('GFGSGPP---****X'))).toBe('');
        const s = convert2525C('GFGSGPP---****X');
        expect(s.ok && s.sidc[6]).toBe('1');
        const e = convert2525C('GFGPGLB----F**X');
        expect(e.ok && e.sidc.slice(8, 10)).toBe('16');
    });
    it('reports modifiers, countries and placeholders the tables do not define', () => {
        expect(msgs(parseLetterSidc('SFGPUCI---ZZQQ-'))).toMatch(/symbol modifier Z.*country QQ|country QQ/);
        expect(msgs(parseLetterSidc('IFGPSRAA--AF---'))).toMatch(/not used/);
        expect(msgs(parseLetterSidc('S*GPUCI--------'))).toMatch(/placeholder/);
    });
});

describe('describeSidc on 2525D codes', () => {
    it('uses 2525D’s own tables', () => {
        expect(describeSidc('11030100001103000100').problems).toEqual([]);
        expect(describeSidc('11035200000000000000').problems).toEqual([]);
        expect(describeSidc('130310000012110000005000000000').problems.join()).toMatch(/500/);
    });
});

describe('the CoT detail', () => {
    it('reads in linear time', () => {
        const x = '<__milicon '.repeat(40000);
        const t = performance.now();
        readMilsymDetail(x);
        expect(performance.now() - t).toBeLessThan(500);
    });
    it('skips comments, CDATA and look-alike names', () => {
        expect(readMilsymDetail('<!-- <__milicon id="10061000001211000000"/> --><__milicon id="10031000001211000000"/>')).toBe('10031000001211000000');
        expect(readMilsymDetail('<__milicon-x id="10061000001211000000"/>')).toBeUndefined();
    });
    it('prefers the type over a detail that names no symbol, and says when they disagree', () => {
        expect(sidcFromCot('a-f-G', '<__milicon id="99999999999999999999"/>')?.fromType).toBe(true);
        const r = sidcFromCot('a-h-A', '<__milicon id="10031000001211000000"/>');
        expect(r?.fromType).toBe(false);
        expect(msgs(r!)).toMatch(/type/);
    });
    it('reports a planned status and keeps Joker in restricted exercise contexts', () => {
        expect(msgs(sidcToCotType('10031010001211000000'))).toMatch(/no status/);
        const j = sidcToCotType('10551000001211000000');
        expect(j.ok && j.type.split('-')[1]).toBe('j');
    });
});
