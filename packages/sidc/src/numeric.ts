/**
 * The numeric SIDC of MIL-STD-2525D and 2525E (Appendix A, A.5): 20 positions in 2525D, 30 in
 * 2525E. A 20-position code read as 2525E has an all-zero Set C.
 *
 *   Set A  1–2 version · 3 context · 4 standard identity · 5–6 symbol set · 7 status ·
 *          8 headquarters/task force/dummy · 9–10 amplifying descriptor
 *   Set B  11–16 entity, entity type, entity subtype · 17–18 sector 1 modifier · 19–20 sector 2 modifier
 *   Set C  21 sector 1 modifier identifier · 22 sector 2 modifier identifier · 23 frame shape ·
 *          24–27 reserved · 28–30 country (GENC numeric)
 */
import {
    AMPLIFYING_DESCRIPTORS,
    CONTEXTS,
    FRAME_SHAPES,
    HQ_TF_DUMMY,
    STANDARD_IDENTITIES,
    STATUSES,
    SYMBOL_SETS,
    SYMBOL_SETS_2525D_ONLY,
    SYMBOL_SETS_APP6E_ONLY,
    VERSIONS,
    lookup,
    type NumericStandard,
    type StandardIdentityGroup,
} from './tables.js';
import {gencCountry} from './genc.js';

/** 2525D Table A-II (PDF p.47): contexts 0–2; 3–9 are reserved for future use. */
const CONTEXTS_2525D = new Set(['0', '1', '2']);

export interface NumericSidc {
    readonly kind: 'numeric';
    /** The code as given, 20 or 30 positions. */
    readonly code: string;
    /** The standard named by the version; undefined for a reserved version. */
    readonly standard: NumericStandard | undefined;
    readonly version: string;
    readonly context: string;
    readonly standardIdentity: string;
    readonly standardIdentityGroup: StandardIdentityGroup | undefined;
    readonly symbolSet: string;
    readonly status: string;
    readonly hqTfDummy: string;
    readonly headquarters: boolean;
    readonly taskForce: boolean;
    readonly feintDummy: boolean;
    readonly amplifyingDescriptor: string;
    /** Positions 11–16. */
    readonly entityCode: string;
    readonly sector1: string;
    readonly sector2: string;
    /** Position 21: '0' means the symbol set's own sector 1 modifiers; more is a common-modifier table (Appendix B). */
    readonly sector1Identifier: string;
    readonly sector2Identifier: string;
    /** Position 23. */
    readonly frameShape: string;
    /** Positions 28–30, GENC numeric; '000' when absent. */
    readonly country: string;
    /**
     * Positions 21–30 of a 30-digit version 10 code: 2525D's conditional version extension (2525D A.5.5), a
     * nation's own use, not 2525E's sector identifiers, frame shape and country. Undefined otherwise.
     */
    readonly nationalExtension?: string;
}

export interface Problem {
    /** 1-based first position the problem is about. */
    readonly position: number;
    readonly message: string;
}

export type ParseResult<T> = {ok: true; sidc: T; problems: readonly Problem[]} | {ok: false; problems: readonly Problem[]};

const NUMERIC = /^[0-9A-F]+$/;

/**
 * Reads a numeric SIDC. A code of the wrong length or with characters outside [0-9A-F] fails; a
 * well-formed code with values the tables don't define parses, with each one listed in `problems`,
 * so a caller can decide whether to draw it.
 */
export function parseNumericSidc(input: string): ParseResult<NumericSidc> {
    if (typeof input !== 'string') return {ok: false, problems: [{position: 1, message: `a SIDC is a string, not ${input === null ? 'null' : typeof input}`}]};
    const code = input.trim().toUpperCase();
    if (code.length !== 20 && code.length !== 30) {
        return {ok: false, problems: [{position: 1, message: `a numeric SIDC has 20 or 30 positions, not ${code.length}`}]};
    }
    if (!NUMERIC.test(code)) return {ok: false, problems: [{position: firstBad(code) + 1, message: 'a numeric SIDC holds only 0-9 and A-F'}]};

    const at = (from: number, to = from) => code.slice(from - 1, to);
    const problems: Problem[] = [];
    const check = (position: number, value: string, known: boolean, what: string) => {
        if (!known) problems.push({position, message: `${what} ${value} is not defined`});
    };

    const version = at(1, 2);
    const versionEntry = lookup(VERSIONS, version);
    check(1, version, !!versionEntry, 'version');
    const standard = versionEntry?.standard;

    const legacy = standard === '2525D' || standard === 'APP-6D';
    const context = at(3);
    check(3, context, legacy ? CONTEXTS_2525D.has(context) : !!lookup(CONTEXTS, context), 'context');
    const standardIdentity = at(4);
    const identity = lookup(STANDARD_IDENTITIES, standardIdentity);
    check(4, standardIdentity, !!identity, 'standard identity');

    const symbolSet = at(5, 6);
    // 2525D and APP-6 split signals intelligence by dimension (50-54); APP-6(E) adds 64 (Table A-4).
    const legacySigint = [...SYMBOL_SETS.filter((s) => s.value !== '50'), ...SYMBOL_SETS_2525D_ONLY];
    const sets = standard === '2525D' || standard === 'APP-6D' ? legacySigint : standard === 'APP-6E' ? [...legacySigint, ...SYMBOL_SETS_APP6E_ONLY] : SYMBOL_SETS;
    check(5, symbolSet, !!lookup(sets, symbolSet), 'symbol set');

    const status = at(7);
    check(7, status, !!lookup(STATUSES, status), 'status');
    const hqTfDummy = at(8);
    check(8, hqTfDummy, !!lookup(HQ_TF_DUMMY, hqTfDummy), 'headquarters/task force/dummy');
    const flags = Number.parseInt(hqTfDummy, 16);
    const amplifyingDescriptor = at(9, 10);
    // The leadership amplifier (71) is 2525E's; 2525D Table A-VI (PDF pp.49-50) has no 7x.
    check(9, amplifyingDescriptor, !!lookup(AMPLIFYING_DESCRIPTORS, amplifyingDescriptor) && !(legacy && amplifyingDescriptor[0] === '7'), 'amplifying descriptor');

    const long = code.length === 30;
    if (!long && (standard === '2525E' || standard === 'APP-6E')) {
        problems.push({position: 21, message: 'a 2525E code has 30 positions; read with an all-zero Set C'});
    }
    // 2525D (2014) A.5.5 (PDF p.126): Set C of a version 10 code is a national extension, "a three digit number
    // pre-assigned to nations", a symbol set digit and six for "whatever use the source nation decides"; "Set C
    // should not be used to reinterpret an approved MIL-STD-2525 symbol". It is kept, never read as 2525E's.
    const extension = long && version === '10';
    const setC = extension ? '0000000000' : long ? at(21, 30) : '0000000000';
    if (extension && at(21, 30) !== '0000000000') {
        problems.push({position: 21, message: 'positions 21–30 of a version 10 code are a national extension (2525D A.5.5): not read'});
    }
    // APP-6(E) defines no frame shape: Annex A reserves positions 23–27.
    const app6e = standard === 'APP-6E';
    const frameShape = app6e ? '0' : setC[2];
    if (app6e && long && at(23, 27) !== '00000') problems.push({position: 23, message: 'positions 23–27 are reserved in APP-6(E) and should be 0'});
    else {
        check(23, frameShape, !!lookup(FRAME_SHAPES, frameShape), 'frame shape');
        if (setC.slice(3, 7) !== '0000') problems.push({position: 24, message: 'positions 24–27 are reserved and should be 0'});
    }
    const country = setC.slice(7, 10);
    if (country !== '000' && !gencCountry(country)) problems.push({position: 28, message: `country ${country} is not a GENC numeric code`});

    return {
        ok: true,
        problems,
        sidc: {
            kind: 'numeric',
            code,
            standard,
            version,
            context,
            standardIdentity,
            standardIdentityGroup: identity?.group,
            symbolSet,
            status,
            hqTfDummy,
            feintDummy: (flags & 1) !== 0,
            headquarters: (flags & 2) !== 0,
            taskForce: (flags & 4) !== 0,
            amplifyingDescriptor,
            entityCode: at(11, 16),
            sector1: at(17, 18),
            sector2: at(19, 20),
            sector1Identifier: setC[0],
            sector2Identifier: setC[1],
            frameShape,
            country,
            ...(extension ? {nationalExtension: at(21, 30)} : {}),
        },
    };
}

/** The fields a numeric SIDC is written from; anything left out is 0. */
export type NumericSidcFields = Partial<Omit<NumericSidc, 'kind' | 'code' | 'standard' | 'standardIdentityGroup' | 'headquarters' | 'taskForce' | 'feintDummy' | 'nationalExtension'>>;

/**
 * Writes a 30-position 2525E SIDC (version 15 unless given). Each field is padded to its width; a field
 * longer than its width throws a RangeError naming it (cutting it would write another symbol's code).
 */
export function formatNumericSidc(fields: NumericSidcFields): string {
    const f = (value: string | undefined, width: number, name = '') => {
        const v = value ?? '';
        if (v.length > width) throw new RangeError(`formatNumericSidc: ${name || 'a field'} "${v}" is longer than its ${width} positions`);
        return v.padStart(width, '0');
    };
    return [
        f(fields.version ?? '15', 2, 'version'),
        f(fields.context, 1, 'context'),
        f(fields.standardIdentity, 1, 'standardIdentity'),
        f(fields.symbolSet, 2, 'symbolSet'),
        f(fields.status, 1, 'status'),
        f(fields.hqTfDummy, 1, 'hqTfDummy'),
        f(fields.amplifyingDescriptor, 2, 'amplifyingDescriptor'),
        f(fields.entityCode, 6, 'entityCode'),
        f(fields.sector1, 2, 'sector1'),
        f(fields.sector2, 2, 'sector2'),
        f(fields.sector1Identifier, 1, 'sector1Identifier'),
        f(fields.sector2Identifier, 1, 'sector2Identifier'),
        f(fields.frameShape, 1, 'frameShape'),
        '0000',
        f(fields.country, 3, 'country'),
    ].join('');
}

function firstBad(code: string): number {
    for (let i = 0; i < code.length; i++) if (!NUMERIC.test(code[i])) return i;
    return 0;
}
