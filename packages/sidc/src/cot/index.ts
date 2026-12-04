/**
 * @zaes/sidc/cot — symbol codes as Cursor on Target (CoT) types, and the CoT detail that carries the
 * exact code.
 *
 * TAK clients draw a single-point symbol from its CoT type (`a-f-G-U-C`): the atoms spell a 2525C
 * warfighting code's battle dimension and function ID, so a type holds only what a 2525C code holds,
 * and nothing past it (echelon, headquarters, status, a 2525D or 2525E entity C does not have). A
 * client that draws 2525D or 2525E reads the exact code from a detail instead: `<__milicon id="…"/>`
 * for a single point, `<__milsym id="…"/>` for a drawing. Send both: every client draws the type,
 * and one that reads the detail draws the code that was sent. Reading CoT, prefer the detail's code
 * ({@link sidcFromCot}).
 *
 * 2525D and 2525E codes reach a type through the 2525C crosswalk ({@link C_TO_D}, read backwards):
 * the entity and its sector modifiers when the crosswalk has them, else the entity alone, else its
 * parent (the entity code cut back a level at a time), else the symbol set's frame. What a type
 * cannot say is listed in `problems`.
 *
 * @module @zaes/sidc/cot
 */
import {parseLetterSidc} from '../letter.js';
import {parseNumericSidc, type Problem} from '../numeric.js';
import {C_TO_D, convert2525C, type Convert2525CResult} from '../2525c/index.js';

export type CotTypeResult =
    | {
          readonly ok: true;
          /** The CoT atom type, e.g. `a-f-G-U-C-I`. */
          readonly type: string;
          /** The 2525C code the type spells (positions 1-10; the rest dashes). */
          readonly letterSidc: string;
          /** What the type does not carry, or where it names a broader symbol than the code. */
          readonly problems: readonly Problem[];
      }
    | {readonly ok: false; readonly problems: readonly Problem[]};

/** CoT affiliation atom (the second) and the 2525C identity letter (position 2) it stands for. */
const COT_TO_LETTER: Readonly<Record<string, string>> = {p: 'P', u: 'U', a: 'A', f: 'F', n: 'N', s: 'S', h: 'H', j: 'J', k: 'K'};

/** 2525C identity letter to the CoT atom. Exercise letters other than Joker and Faker have no atom of their own. */
const LETTER_TO_COT: Readonly<Record<string, readonly [string, boolean]>> = {
    P: ['p', false], U: ['u', false], A: ['a', false], F: ['f', false], N: ['n', false], S: ['s', false], H: ['h', false],
    G: ['p', true], W: ['u', true], M: ['a', true], D: ['f', true], L: ['n', true], J: ['j', false], K: ['k', false],
};

/** 2525D standard identity (position 4) to the CoT atom, and in an exercise (context 1) Joker and Faker. */
const IDENTITY_TO_COT = ['p', 'u', 'a', 'f', 'n', 's', 'h'] as const;

/** The battle dimensions a CoT type spells. */
const DIMENSIONS = /^[PAGSUFXZ]$/;

/** A symbol set's frame, as the 2525C dimension and the function ID's first letter, when the crosswalk lacks a row. */
const SET_ROOT: Readonly<Record<string, string>> = {
    '01': 'A', '02': 'AW', '05': 'P', '06': 'P', '10': 'GU', '11': 'GU', '15': 'GE', '20': 'GI', '27': 'G', '30': 'S', '35': 'U', '36': 'U',
};

/** Warfighting crosswalk rows keyed by what they convert to: `set:entity:sector1:sector2`, in table order. */
let reverse: Map<string, string> | undefined;
function reverseIndex(): Map<string, string> {
    if (reverse) return reverse;
    reverse = new Map();
    for (const [key, [, set, entity, s1, s2]] of Object.entries(C_TO_D)) {
        // Keys are scheme, dimension and function ID (`SGUCI---`); a weather key starts with '='.
        if (key[0] !== 'S' || !DIMENSIONS.test(key[1])) continue;
        const k = `${set}:${entity}:${s1}:${s2}`;
        if (!reverse.has(k)) reverse.set(k, key);
    }
    return reverse;
}

/** The type's atoms from a 2525C identity atom, dimension and function ID (dashes trimmed). */
function atoms(affiliation: string, dimension: string, functionId: string): string {
    return ['a', affiliation, dimension, ...functionId.replace(/[-*]+$/, '').split('')].join('-');
}

function letterOf(affiliationLetter: string, dimension: string, functionId: string): string {
    return `S${affiliationLetter}${dimension}P${functionId.padEnd(6, '-')}-----`;
}

/**
 * The CoT type for a 2525C, 2525D or 2525E code. Only warfighting symbols are CoT atom types: a
 * tactical graphic, METOC, intelligence or stability code has none (`ok: false`).
 */
export function sidcToCotType(input: string): CotTypeResult {
    if (typeof input !== 'string') return parseNumericSidc(input) as CotTypeResult;
    const code = input.trim();
    return /^[A-Za-z]/.test(code) ? fromLetter(code) : fromNumeric(code);
}

function fromLetter(input: string): CotTypeResult {
    const parsed = parseLetterSidc(input);
    if (!parsed.ok) return parsed;
    const s = parsed.sidc;
    const problems: Problem[] = [...parsed.problems];
    if (s.scheme !== 'S') return {ok: false, problems: [...problems, {position: 1, message: `coding scheme ${s.scheme} has no CoT atom type; only warfighting (S) does`}]};
    if (!DIMENSIONS.test(s.dimension)) return {ok: false, problems: [...problems, {position: 3, message: `battle dimension ${s.dimension} has no CoT atom`}]};
    const [affiliation, exercise] = LETTER_TO_COT[s.standardIdentity] ?? ['u', false];
    if (!LETTER_TO_COT[s.standardIdentity]) problems.push({position: 2, message: `identity ${s.standardIdentity} is not defined: sent as unknown`});
    if (exercise) problems.push({position: 2, message: 'a CoT type has no exercise form of this identity: sent as the identity'});
    if (!/^[-*P]$/.test(s.status)) problems.push({position: 4, message: 'a CoT type carries no status'});
    if (/[^-*]/.test(s.modifier)) problems.push({position: 11, message: 'a CoT type carries no symbol modifier (headquarters, task force, echelon, mobility)'});
    if (/[^-*]/.test(s.country)) problems.push({position: 13, message: 'a CoT type carries no country'});
    if (/[^-*]/.test(s.orderOfBattle)) problems.push({position: 15, message: 'a CoT type carries no order of battle'});
    const fn = s.functionId.replace(/\*/g, '-');
    return {ok: true, type: atoms(affiliation, s.dimension, fn), letterSidc: letterOf(s.standardIdentity, s.dimension, fn), problems};
}

function fromNumeric(input: string): CotTypeResult {
    const parsed = parseNumericSidc(input);
    if (!parsed.ok) return parsed;
    const s = parsed.sidc;
    const problems: Problem[] = [...parsed.problems];

    const identity = Number(s.standardIdentity);
    let affiliation: string = IDENTITY_TO_COT[identity] ?? 'u';
    if (IDENTITY_TO_COT[identity] === undefined) problems.push({position: 4, message: `standard identity ${s.standardIdentity} is not defined: sent as unknown`});
    // Exercise (1), and the restricted-target and no-strike exercise contexts (5, 6), keep Joker and Faker.
    const exercise = s.context === '1' || s.context === '5' || s.context === '6';
    if (exercise) {
        if (identity === 5) affiliation = 'j';
        else if (identity === 6) affiliation = 'k';
        else problems.push({position: 3, message: 'a CoT type has no exercise form of this identity: sent as the identity'});
    }
    if (s.context !== '0' && s.context !== '1') {
        problems.push({position: 3, message: exercise ? `a CoT type has no restricted-target or no-strike form (context ${s.context}): sent as exercise` : `context ${s.context} has no CoT form: sent as reality`});
    }
    if (s.status !== '0') problems.push({position: 7, message: `a CoT type carries no status: status ${s.status} sent as present`});
    if (s.hqTfDummy !== '0') problems.push({position: 8, message: 'a CoT type carries no headquarters, task force or feint/dummy'});
    if (s.amplifyingDescriptor !== '00') problems.push({position: 9, message: 'a CoT type carries no echelon or mobility'});
    if (/[^0]/.test(input.trim().slice(20))) problems.push({position: 21, message: 'a CoT type carries no 2525E common modifiers, frame shape or country'});

    const index = reverseIndex();
    const sector = (identifier: string, value: string) => (identifier && identifier !== '0' ? identifier + value : value);
    const s1 = sector(s.sector1Identifier, s.sector1);
    const s2 = sector(s.sector2Identifier, s.sector2);
    const entities = [s.entityCode, `${s.entityCode.slice(0, 4)}00`, `${s.entityCode.slice(0, 2)}0000`, '000000'].filter((e, i, all) => all.indexOf(e) === i);
    let key: string | undefined;
    let matched = '';
    for (const [n, entity] of entities.entries()) {
        const tries = n === 0 ? [[s1, s2], [s1, '00'], ['00', s2], ['00', '00']] : [['00', '00']];
        for (const [a, b] of tries) {
            key = index.get(`${s.symbolSet}:${entity}:${a}:${b}`);
            if (key) {
                matched = `${entity}:${a}:${b}`;
                break;
            }
        }
        if (key) break;
    }
    let dimension: string;
    let fn: string;
    if (key) {
        dimension = key[1];
        fn = key.slice(2);
        const [entity, a, b] = matched.split(':');
        if (entity !== s.entityCode) problems.push({position: 11, message: `entity ${s.entityCode} has no 2525C symbol: sent as ${entity === '000000' ? 'the frame' : entity}`});
        if (a !== s1 && s1 !== '00') problems.push({position: 17, message: `sector 1 modifier ${s1} has no 2525C form`});
        if (b !== s2 && s2 !== '00') problems.push({position: 19, message: `sector 2 modifier ${s2} has no 2525C form`});
    } else {
        const root = SET_ROOT[s.symbolSet];
        if (!root) return {ok: false, problems: [...problems, {position: 5, message: `symbol set ${s.symbolSet} has no CoT atom type; only warfighting symbols do`}]};
        dimension = root[0];
        fn = root.slice(1);
        problems.push({position: 11, message: `entity ${s.entityCode} has no 2525C symbol: sent as the frame`});
    }
    const letterIdentity = Object.entries(COT_TO_LETTER).find(([atom]) => atom === affiliation)?.[1] ?? 'U';
    return {ok: true, type: atoms(affiliation, dimension, fn), letterSidc: letterOf(letterIdentity, dimension, fn), problems};
}

/**
 * The 2525C letter code a CoT atom type spells (positions 1-10, status present), or undefined when it
 * is not one: a non-atom type, an affiliation or dimension CoT does not define, a function ID longer
 * than six. Affiliations `o` (none) and `x` (other) read as unknown.
 */
export function cotTypeToLetterSidc(type: string): string | undefined {
    const parts = type.trim().split('-');
    if (parts[0] !== 'a' || parts.length < 3) return undefined;
    const identity = COT_TO_LETTER[parts[1]] ?? (parts[1] === 'o' || parts[1] === 'x' ? 'U' : undefined);
    if (!identity) return undefined;
    const dimension = parts[2].toUpperCase();
    if (!DIMENSIONS.test(dimension)) return undefined;
    const rest = parts.slice(3);
    if (rest.length > 6 || rest.some((a) => !/^[A-Za-z0-9]$/.test(a))) return undefined;
    return letterOf(identity, dimension, rest.join('').toUpperCase());
}

/**
 * The 2525D (or 2525E) code a CoT atom type names, through the 2525C crosswalk. A type names no
 * echelon, status or other field, so those are left at their defaults.
 */
export function cotTypeToSidc(type: string): Convert2525CResult {
    const letter = typeof type === 'string' ? cotTypeToLetterSidc(type) : undefined;
    if (!letter) return {ok: false, problems: [{position: 1, message: `${type} is not a CoT atom type`}]};
    const converted = convert2525C(letter);
    const affiliation = type.trim().split('-')[1];
    if (converted.ok && (affiliation === 'o' || affiliation === 'x')) {
        return {...converted, problems: [{position: 2, message: `CoT affiliation ${affiliation} has no standard identity: read as unknown`}, ...converted.problems]};
    }
    return converted;
}

/** The CoT detail elements that carry the exact code, as TAK clients write them. */
export const MILSYM_DETAIL = {point: '__milicon', graphic: '__milsym'} as const;

const SIDC_CHARS = /^[A-Za-z0-9*-]{10,30}$/;

/** The longest attribute list read from one detail element; past it the element is not one this module writes. */
const MAX_ATTRIBUTES = 1024;

/** The XML with comments and CDATA sections blanked, so code inside them is never read. Linear in its length. */
function withoutComments(xml: string): string {
    let out = '';
    let at = 0;
    for (;;) {
        const comment = xml.indexOf('<!--', at);
        const cdata = xml.indexOf('<![CDATA[', at);
        const start = comment < 0 ? cdata : cdata < 0 ? comment : Math.min(comment, cdata);
        if (start < 0) return out + xml.slice(at);
        const close = start === comment ? '-->' : ']]>';
        const end = xml.indexOf(close, start);
        out += xml.slice(at, start);
        if (end < 0) return out;
        at = end + close.length;
    }
}

/** Every code carried by a `__milicon` or `__milsym` element, points first, in document order. */
function carriedCodes(xml: string): string[] {
    if (typeof xml !== 'string') return [];
    const text = withoutComments(xml);
    const found: string[] = [];
    for (const name of [MILSYM_DETAIL.point, MILSYM_DETAIL.graphic]) {
        const open = `<${name}`;
        let at = 0;
        // The next '>' at or after `at`, found once and reused while it is still ahead, so many open
        // elements before one '>' cost one scan, not one each.
        let end = -1;
        for (;;) {
            const start = text.indexOf(open, at);
            if (start < 0) break;
            at = start + open.length;
            // The name must end here: `<__milicon-x` is another element.
            if (!/[\s/>]/.test(text[at] ?? '')) continue;
            if (end < at) end = text.indexOf('>', at);
            if (end < 0) break;
            if (end - at > MAX_ATTRIBUTES) continue;
            const id = /(?:^|\s)id\s*=\s*(["'])([^"']*)\1/.exec(text.slice(at, end));
            if (id && SIDC_CHARS.test(id[2].trim())) found.push(id[2].trim());
        }
    }
    return found;
}

/** Whether a carried code names a symbol: it parses, and its version, context, identity and set are defined. */
function usable(code: string): {ok: boolean; problems: readonly Problem[]} {
    const parsed = /^[A-Za-z]/.test(code) ? parseLetterSidc(code) : parseNumericSidc(code);
    if (!parsed.ok) return {ok: false, problems: parsed.problems};
    const fatal = /^[A-Za-z]/.test(code) ? [1, 2, 3] : [1, 3, 4, 5];
    return {ok: !parsed.problems.some((p) => fatal.includes(p.position)), problems: parsed.problems};
}

/**
 * The detail element that carries the exact code: `<__milicon id="…"/>` for a single point (default),
 * `<__milsym id="…"/>` for a drawing. Throws on anything that is not a symbol code, so nothing else
 * reaches the XML.
 */
export function milsymDetail(sidc: string, kind: keyof typeof MILSYM_DETAIL = 'point'): string {
    const code = sidc.trim();
    if (!SIDC_CHARS.test(code)) throw new Error(`not a symbol code: ${JSON.stringify(sidc)}`);
    return `<${MILSYM_DETAIL[kind]} id="${code}"/>`;
}

/** The code in a CoT event's (or its detail's) `__milicon` or `__milsym` element, or undefined. */
export function readMilsymDetail(xml: string): string | undefined {
    return carriedCodes(xml)[0];
}

/**
 * The code a received CoT event stands for: the first detail code that names a symbol (its version,
 * context, identity and set defined), else the type through the 2525C crosswalk (`fromType`). A
 * detail whose affiliation or battle dimension disagrees with the type is still taken, as the exact
 * code, with a problem saying so. Undefined when neither gives one. Comments and CDATA are not read.
 */
export function sidcFromCot(type: string, detailXml = ''): {sidc: string; fromType: boolean; problems: readonly Problem[]} | undefined {
    for (const carried of carriedCodes(detailXml)) {
        const {ok, problems} = usable(carried);
        if (!ok) continue;
        const own = sidcToCotType(carried);
        const sent = typeof type === 'string' ? type.trim().split('-') : [];
        if (own.ok && sent[0] === 'a' && sent.length >= 3) {
            const mine = own.type.split('-');
            if (mine[1] !== sent[1] || mine[2].toUpperCase() !== sent[2].toUpperCase()) {
                return {sidc: carried, fromType: false, problems: [...problems, {position: 1, message: `the detail's code is ${own.type}, the event's type ${type.trim()}: the detail's code is used`}]};
            }
        }
        return {sidc: carried, fromType: false, problems};
    }
    const converted = cotTypeToSidc(type);
    return converted.ok ? {sidc: converted.sidc, fromType: true, problems: converted.problems} : undefined;
}
