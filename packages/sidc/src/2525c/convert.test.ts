import {parseNumericSidc} from '@zaes/sidc';
import {convert2525C, C_TO_D} from '@zaes/sidc/2525c';

const fields = (letter: string) => {
    const r = convert2525C(letter);
    if (!r.ok) throw new Error(`${letter}: ${r.problems.map((p) => p.message).join('; ')}`);
    const parsed = parseNumericSidc(r.sidc);
    if (!parsed.ok) throw new Error(r.sidc);
    return {...parsed.sidc, result: r};
};

describe('convert2525C', () => {
    it('converts a friendly infantry company', () => {
        const s = fields('SFGPUCI----E---');
        expect([s.version, s.context, s.standardIdentity, s.symbolSet, s.status]).toEqual(['11', '0', '3', '10', '0']);
        expect(s.entityCode).toBe('121100');
        expect(s.amplifyingDescriptor).toBe('15');
        expect(s.result.problems).toEqual([]);
    });

    it('converts identity and exercise identity (Table A-I position 2) to context and identity', () => {
        const cases: [string, string, string][] = [
            ['P', '0', '0'], ['U', '0', '1'], ['A', '0', '2'], ['F', '0', '3'], ['N', '0', '4'], ['S', '0', '5'], ['H', '0', '6'],
            ['G', '1', '0'], ['W', '1', '1'], ['M', '1', '2'], ['D', '1', '3'], ['L', '1', '4'], ['J', '1', '5'], ['K', '1', '6'],
        ];
        for (const [letter, context, identity] of cases) {
            const s = fields(`S${letter}GPUCI--------`);
            expect([s.context, s.standardIdentity], letter).toEqual([context, identity]);
        }
    });

    it('converts status (Table A-I position 4)', () => {
        const cases: [string, string][] = [['A', '1'], ['P', '0'], ['C', '2'], ['D', '3'], ['X', '4'], ['F', '5']];
        for (const [letter, status] of cases) expect(fields(`SFG${letter}UCI--------`).status, letter).toBe(status);
    });

    it('converts headquarters, task force and feint/dummy with the echelon (Table A-II)', () => {
        const cases: [string, string][] = [['A', '2'], ['B', '6'], ['C', '3'], ['D', '7'], ['E', '4'], ['F', '1'], ['G', '5']];
        for (const [letter, digit] of cases) {
            const s = fields(`SFGPUCI---${letter}F---`);
            expect([s.hqTfDummy, s.amplifyingDescriptor], letter).toEqual([digit, '16']);
        }
        expect(fields('SFGPUCI----N---').amplifyingDescriptor).toBe('26');
    });

    it('converts mobility and towed arrays', () => {
        expect(fields('SFGPEVAT--MQ---').amplifyingDescriptor).toBe('33');
        expect(fields('SFGPEVAT--MY---').amplifyingDescriptor).toBe('52');
        expect(fields('SFUPS-----NL---').amplifyingDescriptor).toBe('62');
    });

    it('sends installations to their 2525D set, and a feint/dummy installation keeps its mark', () => {
        const s = fields('SFGPIMA---H----');
        expect([s.symbolSet, s.entityCode, s.hqTfDummy]).toEqual(['20', '110100', '0']);
        expect(fields('SFGPIMA---HB---').hqTfDummy).toBe('1');
    });

    it('writes the ISO country as GENC numeric in positions 28-30', () => {
        expect(fields('SFGPUCI-----US-').country).toBe('840');
        const bad = convert2525C('SFGPUCI-----QQG');
        expect(bad.ok && bad.problems.some((p) => p.position === 13)).toBe(true);
    });

    it('converts tactical graphics and their sector modifiers', () => {
        const s = fields('GFGPGPP-------X');
        expect([s.symbolSet, s.entityCode]).toEqual(['25', '130100']);
        const installation = fields('SFGPIRNB--H----');
        expect([installation.entityCode, installation.sector1]).toEqual(['110600', '01']);
    });

    it('reads a three-digit crosswalk modifier as a common-modifier table and its code', () => {
        const s = fields('SFGPEWDLS------');
        // These rows need 2525E's common modifiers, so the code is a 2525E one.
        expect([s.version, s.symbolSet, s.entityCode, s.sector2Identifier, s.sector2]).toEqual(['15', '15', '110701', '1', '04']);
    });

    it('converts weather codes by their whole code', () => {
        const s = fields('WAS-PL----P----');
        expect(s.symbolSet).toBe('45');
    });

    it('draws an unlisted function ID as its nearest listed parent, and says so', () => {
        const r = convert2525C('SFGPUCIQQQ-----');
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        expect(r.matched).toBe('UCI---');
        expect(r.problems.some((p) => p.message.includes('UCIQQQ'))).toBe(true);
    });

    it('fails only a code with no listed parent', () => {
        expect(convert2525C('SFQPUCI--------').ok).toBe(false);
        expect(convert2525C('SFGPUCI--------X').ok).toBe(false);
        // A code without its trailing dashes reads as if they were there.
        expect(convert2525C('SFGPUCI').ok).toBe(true);
    });

    it('converts every crosswalk row to a well-formed 2525D code', () => {
        for (const [key, row] of Object.entries(C_TO_D)) {
            const letter = key.startsWith('=') ? key.slice(1) : `${key[0]}F${key[1]}P${key.slice(2)}-----`;
            const s = fields(letter);
            // Team/Crew (2525E common modifier 162) is 2525D's echelon 11: version 11, not the row's 15.
            const version = key === 'EOBJ----' ? '11' : row[0];
            expect([s.version, s.symbolSet, s.entityCode], key).toEqual([version, row[1], row[2]]);
        }
        expect(fields('EFOPBJ---------').amplifyingDescriptor).toBe('11');
    });
});
