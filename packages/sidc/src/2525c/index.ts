/**
 * @zaes/sidc/2525c — MIL-STD-2525C letter codes as 2525D codes (2525E for the few that need it). A separate entry, so a host that reads
 * only numeric codes does not carry the crosswalk.
 *
 * A letter code names its symbol with the coding scheme, battle dimension and function ID (positions
 * 1, 3 and 5–10), which the crosswalk turns into a 2525D symbol set, entity and sector modifiers (and version). The
 * positions a letter code fills per use are converted by 2525C Appendix A Tables A-I and A-II: standard
 * identity (2), status (4), symbol modifier (11–12: headquarters, task force, feint/dummy, echelon,
 * mobility, towed array, installation) and country (13–14, ISO 3166-1 two-letter, written as the GENC
 * numeric code in positions 28–30). Order of battle (15) has no 2525D field and is dropped.
 *
 * @module @zaes/sidc/2525c
 */
import {GENC_COUNTRIES} from '../genc.js';
import {parseLetterSidc} from '../letter.js';
import {formatNumericSidc, type Problem} from '../numeric.js';
import {C_TO_D} from './data2525c.js';

export {C_TO_D};

export type Convert2525CResult =
    | {
          readonly ok: true;
          /** The 30-position code: 2525D (version 10 or 11), or 2525E (15) where the symbol needs its common modifiers. */
          readonly sidc: string;
          readonly problems: readonly Problem[];
          /** Where the crosswalk says 2525C and 2525D draw or name the symbol differently. */
          readonly note?: string;
          /** The function ID the crosswalk matched, when the code's own was not listed and a parent's was. */
          readonly matched?: string;
      }
    | {readonly ok: false; readonly problems: readonly Problem[]};

/** Position 2 (Table A-I): [context, standard identity]. Exercise identities are context 1 in 2525D. */
const IDENTITY: Readonly<Record<string, readonly [string, string]>> = {
    P: ['0', '0'], U: ['0', '1'], A: ['0', '2'], F: ['0', '3'], N: ['0', '4'], S: ['0', '5'], H: ['0', '6'],
    G: ['1', '0'], W: ['1', '1'], M: ['1', '2'], D: ['1', '3'], L: ['1', '4'], J: ['1', '5'], K: ['1', '6'],
};

/** Position 4 (Table A-I) to 2525D status. */
const STATUS: Readonly<Record<string, string>> = {A: '1', P: '0', C: '2', D: '3', X: '4', F: '5'};

/** A tactical graphic's position 4 (Table B-I): Suspected is 2525D's Planned/Anticipated/Suspect, Known is Present. */
const GRAPHIC_STATUS: Readonly<Record<string, string>> = {A: '1', S: '1', P: '0', K: '0'};

/** Position 11 (Table A-II): headquarters, task force and feint/dummy, as 2525D's digit. */
const HQ_TF_DUMMY: Readonly<Record<string, string>> = {A: '2', B: '6', C: '3', D: '7', E: '4', F: '1', G: '5'};

/** Position 12 (Table A-II) with position 11 a dash or A–G: echelon, as 2525D's amplifying descriptor. */
const ECHELON: Readonly<Record<string, string>> = {
    A: '11', B: '12', C: '13', D: '14', E: '15', F: '16', G: '17', H: '18',
    I: '21', J: '22', K: '23', L: '24', M: '25', N: '26',
};

/** Positions 11–12 (Table A-II), mobility and towed arrays, as 2525D's amplifying descriptor. */
const MOBILITY: Readonly<Record<string, string>> = {
    MO: '31', MP: '32', MQ: '33', MR: '34', MS: '35', MT: '36', MW: '37',
    MU: '41', MV: '42', MX: '51', MY: '52', NS: '61', NL: '62',
};

const blank = (c: string) => c === '-' || c === '*';

/** The crosswalk row for a code, trying parents (the function ID cut back a character at a time) if need be. */
function lookup(code: string): {row: readonly [string, string, string, string, string, string]; functionId: string} | undefined {
    const exact = C_TO_D[`=${code}`];
    if (exact) return {row: exact, functionId: code.slice(4, 10)};
    let fn = code.slice(4, 10);
    for (;;) {
        const row = C_TO_D[code[0] + code[2] + fn];
        if (row) return {row, functionId: fn};
        const last = fn.replace(/-+$/, '').length - 1;
        if (last < 0) return undefined;
        fn = `${fn.slice(0, last)}-${fn.slice(last + 1)}`;
    }
}

/** The ISO 3166-1 two-letter code as GENC numeric, or undefined. */
function countryOf(digraph: string): string | undefined {
    return GENC_COUNTRIES.find((c) => c[2] === digraph)?.[0];
}

/** Splits a crosswalk sector value: two digits, or three where the first names the common-modifier table. */
function sector(value: string): {identifier: string; code: string} {
    return value.length === 3 ? {identifier: value[0], code: value.slice(1)} : {identifier: '0', code: value};
}

/**
 * Converts a 2525C letter code to a 30-position 2525D (or 2525E) code. A function ID the crosswalk does not list
 * is converted as its nearest listed parent, with a problem; values the tables don't define are
 * problems too, and only a code with no listed parent at all fails.
 */
export function convert2525C(input: string): Convert2525CResult {
    const parsed = parseLetterSidc(input);
    if (!parsed.ok) return parsed;
    const problems: Problem[] = [...parsed.problems];
    const code = parsed.sidc.code;
    // The special C2 headquarters component (S*G*UH----, 2525C Table VI field AA, APP-6(B) figure 9): a
    // headquarters, its name (AA) in the frame. The crosswalk has no row for it; 2525D/E draw it as
    // Command and Control (10 110000), whose drawing is the AA field, with the headquarters staff.
    const specialC2 = code[0] === 'S' && code[2] === 'G' && code.slice(4, 10) === 'UH----';
    // The sea surface and subsurface dimensions themselves (S*S*------, S*U*------): the crosswalk lists the
    // other dimensions' roots but not these two; each is its symbol set's frame with no icon.
    // They are also the last parent of a function ID with no listed parent (APP-6(B)'s Iceberg, S*S*ZI).
    const rootSet = code[0] === 'S' ? ({S: '30', U: '35'} as Record<string, string>)[code[2]] : undefined;
    const rootRow = rootSet ? {row: ['11', rootSet, '000000', '00', '00', ''] as const, functionId: '------'} : undefined;
    const found = specialC2
        ? {row: ['11', '10', '110000', '00', '00', ''] as const, functionId: 'UH----'}
        : rootRow && code.slice(4, 10) === '------'
          ? rootRow
          : (lookup(code) ?? rootRow);
    if (!found) return {ok: false, problems: [...problems, {position: 5, message: `${code} is not in the 2525C crosswalk`}]};
    const [version, symbolSet, entityCode, s1, s2, note] = found.row;
    if (found.functionId !== code.slice(4, 10)) {
        problems.push({position: 5, message: `function ID ${code.slice(4, 10)} is not in the 2525C crosswalk: drawn as ${found.functionId}`});
    }

    const metoc = code[0] === 'W';
    const graphic = code[0] === 'G';
    const [context, standardIdentity] = metoc ? ['0', '0'] : IDENTITY[code[1]] ?? ['0', '1'];
    const status = metoc || blank(code[3]) ? '0' : ((graphic ? GRAPHIC_STATUS : STATUS)[code[3]] ?? '0');

    // Positions 11-12: Table A-II; for a tactical graphic Table B-II (a dash, then the echelon); unused in
    // signals intelligence (Table D-I). Values a table does not define are in the parse's problems already.
    let hqTfDummy = specialC2 ? '2' : '0';
    let amplifyingDescriptor = '00';
    const [m1, m2] = [code[10], code[11]];
    if (graphic) {
        if (blank(m1) && ECHELON[m2]) amplifyingDescriptor = ECHELON[m2];
    } else if (!metoc && code[0] !== 'I') {
        const pair = m1 + m2;
        if (m1 === 'H') {
            if (m2 === 'B') hqTfDummy = '1';
        } else if (m1 === 'M' || m1 === 'N') {
            if (MOBILITY[pair]) amplifyingDescriptor = MOBILITY[pair];
        } else {
            if (HQ_TF_DUMMY[m1]) hqTfDummy = HQ_TF_DUMMY[m1];
            if (ECHELON[m2]) amplifyingDescriptor = ECHELON[m2];
        }
    }

    // A digraph GENC lacks is in the parse's problems.
    const digraph = code.slice(12, 14);
    const country = !metoc && /^[A-Z]{2}$/.test(digraph) ? (countryOf(digraph) ?? '000') : '000';

    let one = sector(s1);
    const two = sector(s2);
    let v = version;
    // A symbol defined at team level (2525C's Emergency Team, E*O*BJ) is the crosswalk's common modifier
    // Team/Crew (support level, 162). 2525C draws it as the team echelon above the frame: with no echelon
    // of its own, the code takes echelon Team/Crew, and the modifier (and 2525E's version for it) goes.
    if (one.identifier === '1' && one.code === '62' && amplifyingDescriptor === '00' && two.code === '00') {
        amplifyingDescriptor = '11';
        one = {code: '00', identifier: '0'};
        v = '11';
    }
    // A version 10 code's Set C is a national extension (2525D A.5.5): a country or common modifier needs version 11.
    if (v === '10' && (country !== '000' || one.identifier !== '0' || two.identifier !== '0')) v = '11';
    const sidc = formatNumericSidc({
        version: v,
        context,
        standardIdentity,
        symbolSet,
        status,
        hqTfDummy,
        amplifyingDescriptor,
        entityCode,
        sector1: one.code,
        sector2: two.code,
        sector1Identifier: one.identifier,
        sector2Identifier: two.identifier,
        country,
    });
    return {
        ok: true,
        sidc,
        problems,
        ...(note ? {note} : {}),
        ...(found.functionId !== code.slice(4, 10) ? {matched: found.functionId} : {}),
    };
}
