import {describe, expect, it} from 'vitest';
import {parseNumericSidc} from '@zaes/sidc';
import {C_TO_D} from '@zaes/sidc/2525c';
import {cotTypeToLetterSidc, cotTypeToSidc, milsymDetail, readMilsymDetail, sidcFromCot, sidcToCotType} from '@zaes/sidc/cot';

const typeOf = (sidc: string) => {
    const r = sidcToCotType(sidc);
    if (!r.ok) throw new Error(`${sidc}: ${r.problems.map((p) => p.message).join('; ')}`);
    return r;
};
const messages = (r: {problems: readonly {message: string}[]}) => r.problems.map((p) => p.message).join(' | ');

describe('letter codes and CoT types', () => {
    it('spells a warfighting code as atoms', () => {
        expect(typeOf('SFGPUCI----F---').type).toBe('a-f-G-U-C-I');
        expect(typeOf('SHGPEVAT-------').type).toBe('a-h-G-E-V-A-T');
        expect(typeOf('SHAPMFF--------').type).toBe('a-h-A-M-F-F');
        expect(typeOf('SUZP-----------').type).toBe('a-u-Z');
    });

    it('reads a type back as the letter code it spells', () => {
        expect(cotTypeToLetterSidc('a-f-G-U-C-I')).toBe('SFGPUCI--------');
        expect(cotTypeToLetterSidc('a-h-A-M-F-F')).toBe('SHAPMFF--------');
        expect(cotTypeToLetterSidc('a-u-X')).toBe('SUXP-----------');
        expect(cotTypeToLetterSidc('a-j-G')).toBe('SJGP-----------');
        expect(cotTypeToLetterSidc('a-o-G')).toBe('SUGP-----------');
    });

    it('refuses what is not a CoT atom type', () => {
        for (const t of ['b-m-p-w', 'a-q-G', 'a-f-Q', 'a-f', 'a-f-G-U-C-I-X-Y-Z-W', 'a-f-G-UC', 'u-d-f']) expect(cotTypeToLetterSidc(t), t).toBeUndefined();
        expect(cotTypeToSidc('b-m-p-w').ok).toBe(false);
    });

    it('has no type for a code that is not warfighting', () => {
        expect(sidcToCotType('GFGPGPP---****X').ok).toBe(false);
        expect(sidcToCotType('WAS-PLT---P----').ok).toBe(false);
    });

    it('says what a letter code loses', () => {
        const r = typeOf('SFGAUCI---DFUS-');
        expect(r.type).toBe('a-f-G-U-C-I');
        expect(messages(r)).toMatch(/status/);
        expect(messages(r)).toMatch(/symbol modifier/);
        expect(messages(r)).toMatch(/country/);
        expect(typeOf('SDGPUCI--------').problems[0].message).toMatch(/exercise/);
        expect(typeOf('SKGPUCI--------').type).toBe('a-k-G-U-C-I');
    });
});

describe('2525D and 2525E codes and CoT types', () => {
    it('finds the 2525C row a numeric code converts from', () => {
        // Infantry, friend, company: the echelon is lost.
        const inf = typeOf('10031000151211000000');
        expect(inf.type).toBe('a-f-G-U-C-I');
        expect(messages(inf)).toMatch(/echelon/);
        // Fixed-wing fighter, hostile.
        expect(typeOf('10060100001101040000').type).toBe('a-h-A-M-F-F');
        // A frame alone.
        expect(typeOf('10031000000000000000').type).toBe('a-f-G');
        expect(typeOf('10010000000000000000').type).toBe('a-u-Z');
    });

    it('takes 2525E codes the same way and reports Set C', () => {
        const r = typeOf('130310000012110000000000000840');
        expect(r.type).toBe('a-f-G-U-C-I');
        expect(messages(r)).toMatch(/common modifiers, frame shape or country/);
    });

    it('sends an entity 2525C lacks as its parent, saying so', () => {
        // Land unit entity with a sub-subtype the crosswalk does not list falls back a level.
        const r = typeOf('10031000001211990000');
        expect(r.type.startsWith('a-f-G-U-C-I')).toBe(true);
        expect(messages(r)).toMatch(/has no 2525C symbol/);
    });

    it('maps exercise Joker and Faker, and reports other exercise identities', () => {
        expect(typeOf('10151000001211000000').type).toBe('a-j-G-U-C-I');
        expect(typeOf('10161000001211000000').type).toBe('a-k-G-U-C-I');
        expect(messages(typeOf('10131000001211000000'))).toMatch(/exercise/);
    });

    it('has no type for control measures or METOC', () => {
        expect(sidcToCotType('10032500001101000000').ok).toBe(false);
        expect(sidcToCotType('10004500001101000000').ok).toBe(false);
    });

    it('goes CoT to 2525D and back for every warfighting row of the crosswalk', () => {
        const misses: string[] = [];
        let n = 0;
        for (const key of Object.keys(C_TO_D)) {
            if (key[0] !== 'S' || !/^[PAGSUFXZ]$/.test(key[1])) continue;
            const type = ['a', 'f', key[1], ...key.slice(2).replace(/-+$/, '').split('')].join('-');
            const d = cotTypeToSidc(type);
            if (!d.ok) {
                misses.push(`${type}: ${messages(d)}`);
                continue;
            }
            const back = sidcToCotType(d.sidc);
            n++;
            if (!back.ok) misses.push(`${type} -> ${d.sidc}: ${messages(back)}`);
            // Several 2525C codes can convert to one 2525D code; then the first in the crosswalk comes back.
            else if (back.type !== type && cotTypeToSidc(back.type).ok && (cotTypeToSidc(back.type) as {sidc: string}).sidc !== d.sidc) misses.push(`${type} -> ${d.sidc} -> ${back.type}`);
        }
        expect(n).toBeGreaterThan(700);
        expect(misses).toEqual([]);
    });

    it('converts a type to a valid 2525D code', () => {
        const r = cotTypeToSidc('a-f-G-U-C-I');
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        const p = parseNumericSidc(r.sidc);
        expect(p.ok && [p.sidc.symbolSet, p.sidc.entityCode, p.sidc.standardIdentity]).toEqual(['10', '121100', '3']);
    });
});

describe('the milsym detail', () => {
    it('writes the exact code for a point and a drawing', () => {
        expect(milsymDetail('10031000151211000000')).toBe('<__milicon id="10031000151211000000"/>');
        expect(milsymDetail('SFGPUCI----F---', 'graphic')).toBe('<__milsym id="SFGPUCI----F---"/>');
    });

    it('refuses anything that is not a code', () => {
        expect(() => milsymDetail('"/><x')).toThrow();
        expect(() => milsymDetail('123')).toThrow();
    });

    it('reads the code back from a detail or a whole event', () => {
        const event = `<event version="2.0" uid="u1" type="a-f-G-U-C-I"><point lat="1" lon="2"/><detail><contact callsign="A"/><__milicon id="130310000012110000000000000840"><unitmodifier code="T">1</unitmodifier></__milicon></detail></event>`;
        expect(readMilsymDetail(event)).toBe('130310000012110000000000000840');
        expect(readMilsymDetail(`<__milsym version="1" id='SFGPUCI----F---'/>`)).toBe('SFGPUCI----F---');
        expect(readMilsymDetail('<detail/>')).toBeUndefined();
        expect(readMilsymDetail('<__milicon id="nope"/>')).toBeUndefined();
    });

    it('prefers the detail and falls back to the type', () => {
        expect(sidcFromCot('a-f-G-U-C-I', '<__milicon id="10031000151211000000"/>')).toMatchObject({sidc: '10031000151211000000', fromType: false});
        const fromType = sidcFromCot('a-f-G-U-C-I');
        expect(fromType?.fromType).toBe(true);
        expect(fromType?.sidc.slice(10, 16)).toBe('121100');
        expect(sidcFromCot('b-m-p-w')).toBeUndefined();
    });
});

describe('common sector modifiers coded 00', () => {
    it('says a common modifier with code 00 has no CoT form, as it does any other', async () => {
        const {formatNumericSidc} = await import('@zaes/sidc');
        // Common modifier 100 (sector 1: Unmanned Aircraft) is identifier 1, code 00: a modifier, not Unspecified.
        const sidc = formatNumericSidc({standardIdentity: '3', symbolSet: '10', entityCode: '121100', sector1Identifier: '1', sector1: '00'});
        expect(messages(sidcToCotType(sidc))).toContain('sector 1 modifier 100 has no 2525C form');
        const plain = formatNumericSidc({standardIdentity: '3', symbolSet: '10', entityCode: '121100'});
        expect(messages(sidcToCotType(plain))).not.toContain('sector 1 modifier');
    });
});
