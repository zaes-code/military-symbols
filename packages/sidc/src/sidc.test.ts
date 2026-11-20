import {formatNumericSidc, parseSidc, parseNumericSidc, parseLetterSidc, VERSIONS, SYMBOL_SETS} from '@zaes/sidc';

describe('numeric SIDC (2525E Change 1, Appendix A)', () => {
    // 2525E(1), reality, friend, land unit 121100, fully capable, task force HQ, a sea-surface
    // frame-shape override, country 840.
    const code = '15' + '0' + '3' + '10' + '2' + '6' + '00' + '121100' + '00' + '00' + '0' + '0' + 'A' + '0000' + '840';

    it('reads every position of a 30-position code', () => {
        expect(code).toHaveLength(30);
        const r = parseNumericSidc(code);
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        expect(r.sidc).toMatchObject({
            standard: '2525E',
            version: '15',
            context: '0',
            standardIdentity: '3',
            standardIdentityGroup: 'Friend',
            symbolSet: '10',
            status: '2',
            hqTfDummy: '6',
            headquarters: true,
            taskForce: true,
            feintDummy: false,
            amplifyingDescriptor: '00',
            entityCode: '121100',
            frameShape: 'A',
            country: '840',
        });
    });

    it('knows versions 15 and 16 (2525E Change 1, APP-6(E)(2)), which Table A-I added', () => {
        expect(VERSIONS.map((v) => v.value)).toEqual(['10', '11', '12', '13', '14', '15', '16']);
        const r = parseNumericSidc('16' + '0'.repeat(28));
        expect(r.ok && r.sidc.standard).toBe('APP-6E');
    });

    it('lists the 20 symbol sets of Table A-IV, with 47 and the single SIGINT set 50', () => {
        expect(SYMBOL_SETS).toHaveLength(20);
        expect(SYMBOL_SETS.map((s) => s.value)).toContain('47');
        expect(SYMBOL_SETS.map((s) => s.value)).not.toContain('51');
    });

    it('accepts 2525D SIGINT sets 51–54 for a 2525D code only', () => {
        const d = parseNumericSidc('10035100001100000000');
        expect(d.ok && d.problems).toEqual([]);
        const e = parseNumericSidc('150351000011000000000000000000');
        expect(e.ok && e.problems.map((p) => p.position)).toEqual([5]);
    });

    it('accepts APP-6(E) sets 51-54 and 64 for an APP-6(E) code (APP-6(E) Table A-4)', () => {
        for (const set of ['51', '52', '53', '54', '64']) {
            const a = parseNumericSidc(`1603${set}000011000000000000000000`);
            expect(a.ok && a.problems).toEqual([]);
            const e = parseNumericSidc(`1503${set}000011000000000000000000`);
            expect(e.ok && e.problems.map((p) => p.position)).toEqual([5]);
        }
        const d = parseNumericSidc('11036400001100000000');
        expect(d.ok && d.problems.map((p) => p.position)).toEqual([5]);
    });

    it('reports undefined values without refusing the code', () => {
        // Context 9 and symbol set 99 are undefined; everything else is valid.
        const r = parseNumericSidc('15' + '9' + '3' + '99' + '0' + '0' + '00' + '0'.repeat(20));
        expect(r.ok).toBe(true);
        expect(r.ok && r.problems.map((p) => p.position)).toEqual([3, 5]);
    });

    it('refuses the wrong length and stray characters', () => {
        expect(parseNumericSidc('1003100000').ok).toBe(false);
        expect(parseNumericSidc('1003100000000000000Z').ok).toBe(false);
    });

    it('writes what it reads', () => {
        const written = formatNumericSidc({standardIdentity: '6', symbolSet: '15', entityCode: '120100', country: '643'});
        expect(written).toHaveLength(30);
        const r = parseNumericSidc(written);
        expect(r.ok && r.sidc).toMatchObject({version: '15', standardIdentityGroup: 'Hostile', symbolSet: '15', entityCode: '120100', country: '643'});
    });
});

describe('letter SIDC (2525C, Appendix A Table A-I)', () => {
    it('reads a warfighting code', () => {
        const r = parseLetterSidc('SFGPUCI---*****');
        expect(r.ok && r.sidc).toMatchObject({scheme: 'S', standardIdentityGroup: 'Friend', exercise: false, dimension: 'G', status: 'P', functionId: 'UCI---'});
        expect(r.ok && r.problems).toEqual([]);
    });

    it('reads exercise identities into their frame family', () => {
        const r = parseLetterSidc('SKAPMF----*****');
        expect(r.ok && r.sidc).toMatchObject({standardIdentityGroup: 'Hostile', exercise: true});
    });

    it('is chosen by parseSidc for a 15-character code', () => {
        expect(parseSidc('sfgpuci---*****').ok && parseSidc('SFGPUCI---*****')).toMatchObject({sidc: {kind: 'letter'}});
        expect(parseSidc('10031000001211000000')).toMatchObject({ok: true, sidc: {kind: 'numeric', standard: '2525D'}});
    });
});

describe('2525C codes with their trailing dashes dropped', () => {
    it('reads a short letter code with dashes filling the rest, and says so', () => {
        const r = parseSidc('SFGPUCI');
        expect(r.ok).toBe(true);
        if (!r.ok || r.sidc.kind !== 'letter') return;
        expect(r.sidc.code).toBe('SFGPUCI--------');
        expect(r.problems.some((p) => p.position === 8)).toBe(true);
    });

    it('refuses a letter code that is too long, as a 2525C code', () => {
        const r = parseSidc('SFGPUCI--------X');
        expect(r.ok).toBe(false);
        expect(r.problems[0].message).toContain('2525C');
    });
});
