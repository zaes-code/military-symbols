/**
 * The 15-character letter SIDC of MIL-STD-2525C (Appendix A, A.5.2 and Table A-I):
 *
 *   1 coding scheme · 2 standard identity · 3 battle dimension (or category) · 4 status ·
 *   5–10 function ID · 11–12 symbol modifier · 13–14 country (ISO 3166-1) · 15 order of battle
 *
 * A dash fills an unused position and an asterisk a user-defined one. METOC (`W`) codes use their
 * own layout (2525C Appendix C) and are read only for scheme and length here.
 */
import type {CodeEntry, StandardIdentityGroup} from './tables.js';
import type {ParseResult, Problem} from './numeric.js';

/** 2525C Table A-I, position 1, with the appendix each scheme is defined in. */
export const CODING_SCHEMES: readonly (CodeEntry & {appendix: string})[] = [
    {value: 'S', name: 'Warfighting', appendix: 'A'},
    {value: 'G', name: 'Tactical Graphics', appendix: 'B'},
    {value: 'W', name: 'Meteorological and Oceanographic', appendix: 'C'},
    {value: 'I', name: 'Signals Intelligence', appendix: 'D'},
    {value: 'O', name: 'Stability Operations', appendix: 'E'},
    {value: 'E', name: 'Emergency Management', appendix: 'G'},
];

/** 2525C Table A-I, position 2, with whether it is the exercise form and its frame family. */
export const LETTER_IDENTITIES: readonly (CodeEntry & {exercise: boolean; group: StandardIdentityGroup})[] = [
    {value: 'P', name: 'Pending', exercise: false, group: 'Unknown'},
    {value: 'U', name: 'Unknown', exercise: false, group: 'Unknown'},
    {value: 'A', name: 'Assumed Friend', exercise: false, group: 'Friend'},
    {value: 'F', name: 'Friend', exercise: false, group: 'Friend'},
    {value: 'N', name: 'Neutral', exercise: false, group: 'Neutral'},
    {value: 'S', name: 'Suspect', exercise: false, group: 'Hostile'},
    {value: 'H', name: 'Hostile', exercise: false, group: 'Hostile'},
    {value: 'G', name: 'Exercise Pending', exercise: true, group: 'Unknown'},
    {value: 'W', name: 'Exercise Unknown', exercise: true, group: 'Unknown'},
    {value: 'M', name: 'Exercise Assumed Friend', exercise: true, group: 'Friend'},
    {value: 'D', name: 'Exercise Friend', exercise: true, group: 'Friend'},
    {value: 'L', name: 'Exercise Neutral', exercise: true, group: 'Neutral'},
    {value: 'J', name: 'Joker', exercise: true, group: 'Hostile'},
    {value: 'K', name: 'Faker', exercise: true, group: 'Hostile'},
];

/** 2525C Table A-I, position 3, for the warfighting scheme. */
export const BATTLE_DIMENSIONS: readonly CodeEntry[] = [
    {value: 'P', name: 'Space'},
    {value: 'A', name: 'Air'},
    {value: 'G', name: 'Ground'},
    {value: 'S', name: 'Sea Surface'},
    {value: 'U', name: 'Sea Subsurface'},
    {value: 'F', name: 'SOF'},
    {value: 'X', name: 'Other (no frame)'},
    {value: 'Z', name: 'Unknown'},
];

/** 2525C Table A-I, position 4. */
export const LETTER_STATUSES: readonly CodeEntry[] = [
    {value: 'A', name: 'Anticipated/Planned'},
    {value: 'P', name: 'Present'},
    {value: 'C', name: 'Present/Fully capable'},
    {value: 'D', name: 'Present/Damaged'},
    {value: 'X', name: 'Present/Destroyed'},
    {value: 'F', name: 'Present/Full to capacity'},
];

/** 2525C Table A-I, position 15. */
export const ORDERS_OF_BATTLE: readonly CodeEntry[] = [
    {value: 'A', name: 'Air OB'},
    {value: 'E', name: 'Electronic OB'},
    {value: 'C', name: 'Civilian OB'},
    {value: 'G', name: 'Ground OB'},
    {value: 'N', name: 'Maritime OB'},
    {value: 'S', name: 'Strategic Force Related'},
];

/** 2525C Table B-I, position 15 of a tactical graphic (coding scheme G). */
export const GRAPHIC_ORDERS_OF_BATTLE: readonly CodeEntry[] = [{value: 'X', name: 'Control Markings'}];

export interface LetterSidc {
    readonly kind: 'letter';
    readonly standard: '2525C';
    readonly code: string;
    readonly scheme: string;
    readonly standardIdentity: string;
    readonly standardIdentityGroup: StandardIdentityGroup | undefined;
    readonly exercise: boolean;
    /** Battle dimension for the warfighting scheme; the category for the others. */
    readonly dimension: string;
    readonly status: string;
    readonly functionId: string;
    readonly modifier: string;
    readonly country: string;
    readonly orderOfBattle: string;
}

const LETTERS = /^[A-Z0-9*-]{15}$/;
const unused = (c: string) => c === '-' || c === '*';

/**
 * Reads a 2525C letter SIDC. Values the tables don't define are listed in `problems`. A code given
 * without its trailing unused positions (`SFGPUCI` for `SFGPUCI--------`, as some systems store
 * them) is read with dashes filling them, and `problems` says so; at least scheme, identity, dimension
 * and status (4 characters) are needed.
 */
export function parseLetterSidc(input: string): ParseResult<LetterSidc> {
    let code = input.trim().toUpperCase();
    const problems: Problem[] = [];
    if (code.length >= 4 && code.length < 15 && /^[A-Z0-9*-]+$/.test(code)) {
        problems.push({position: code.length + 1, message: `${code.length} characters: positions ${code.length + 1}-15 read as unused (-)`});
        code = code.padEnd(15, '-');
    }
    if (!LETTERS.test(code)) {
        const why = code.length === 15 ? 'has 15 characters of A-Z, 0-9, - and *' : `has 15 characters, not ${code.length}`;
        return {ok: false, problems: [{position: 1, message: `a 2525C SIDC ${why}`}]};
    }
    const check = (position: number, value: string, table: readonly CodeEntry[], what: string) => {
        if (!unused(value) && !table.some((e) => e.value === value)) problems.push({position, message: `${what} ${value} is not defined`});
    };
    const scheme = code[0];
    check(1, scheme, CODING_SCHEMES, 'coding scheme');
    const metoc = scheme === 'W';
    const identity = metoc ? undefined : LETTER_IDENTITIES.find((e) => e.value === code[1]);
    if (!metoc) {
        check(2, code[1], LETTER_IDENTITIES, 'standard identity');
        if (scheme === 'S') check(3, code[2], BATTLE_DIMENSIONS, 'battle dimension');
        check(4, code[3], LETTER_STATUSES, 'status');
        check(15, code[14], scheme === 'G' ? GRAPHIC_ORDERS_OF_BATTLE : ORDERS_OF_BATTLE, 'order of battle');
    }
    return {
        ok: true,
        problems,
        sidc: {
            kind: 'letter',
            standard: '2525C',
            code,
            scheme,
            standardIdentity: code[1],
            standardIdentityGroup: identity?.group,
            exercise: identity?.exercise ?? false,
            dimension: code[2],
            status: code[3],
            functionId: code.slice(4, 10),
            modifier: code.slice(10, 12),
            country: code.slice(12, 14),
            orderOfBattle: code[14],
        },
    };
}
