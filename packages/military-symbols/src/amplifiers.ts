/**
 * Amplifiers around a symbol: the text fields of MIL-STD-2525E Table VI placed as each appendix's
 * placement figure shows them (C-2 space, D-3 air, E-3 land unit, E-4 land equipment, E-5 land
 * installation, F-2 dismounted individual, G-2 sea surface, H-3 sea subsurface, I-2 activities,
 * K-2 cyberspace), and the graphic amplifiers that belong to the symbol itself: direction of
 * movement (Q, 5.3.7.9), speed leader (AJ, 5.3.7.13.3) and engagement bar (AO, 5.3.7.15).
 *
 * Amplifiers measured on the map (area of uncertainty, dead-reckoning trailer, pairing line,
 * distance and azimuth) belong to the map renderers, not to the symbol's picture.
 */
import {GENC_COUNTRIES} from '@zaes/sidc';


/** The text fields of Table VI that are placed around a symbol, by their field letters. */
export interface Amplifiers {
    /** Quantity. */
    readonly C?: string;
    /** Reinforced (+), reduced (-) or both (±). */
    readonly F?: string;
    /** Staff comments. */
    readonly G?: string;
    /** Additional information. */
    readonly H?: string;
    /** Evaluation rating: a reliability letter and a credibility digit. */
    readonly J?: string;
    /** Combat effectiveness. */
    readonly K?: string;
    /** Signature equipment ("!"). */
    readonly L?: string;
    /** Higher formation. */
    readonly M?: string;
    /** IFF/SIF/AIS. */
    readonly P?: string;
    /** Direction of movement, in degrees clockwise from north (drawn as an arrow, 5.3.7.9). */
    readonly Q?: number;
    /** Unique designation. */
    readonly T?: string;
    /** A control measure's second unique designation (Appendix L templates). */
    readonly T1?: string;
    /** A control measure's second additional information field. */
    readonly H1?: string;
    /** A control measure's second date-time group (the end of an effective period). */
    readonly W1?: string;
    /** Hostile indicator: "ENY" (Table VI); drawn by itself on a hostile control measure whose template has it. */
    readonly N?: string;
    /** Target number. */
    readonly AP?: string;
    /** Target number extension (Table VI AP1): two or three digits, written after AP as `AP-##`. */
    readonly AP1?: string;
    /** Controlling headquarters (Table VI T2), for fire support control measures. */
    readonly T2?: string;
    /** Type. */
    readonly V?: string;
    /** Date-time group. */
    readonly W?: string;
    /** Altitude or depth. */
    readonly X?: string;
    /** Location. */
    readonly Y?: string;
    /** Speed. */
    readonly Z?: string;
    /** Special C2 headquarters name, written inside the frame. */
    readonly AA?: string;
    /** Platform type (ELNOT or CENOT). */
    readonly AD?: string;
    /** Equipment teardown time, in minutes. */
    readonly AE?: string;
    /** Common identifier. */
    readonly AF?: string;
    /** Speed leader: direction in degrees from north and length in pixels (5.3.7.13.3). */
    readonly AJ?: {readonly direction: number; readonly length: number};
    /** Area of uncertainty (5.3.7.13.1), in map units round the symbol's position: drawn on the map, not by `renderSymbol`. */
    readonly AH?: AreaOfUncertainty;
    /** Dead reckoning trailer (5.3.7.13.2): drawn on the map, not by `renderSymbol`. */
    readonly AI?: DeadReckoningTrailer;
    /** Pairing line (5.3.7.13.4) to another object: drawn on the map, not by `renderSymbol`. */
    readonly AK?: PairingLine;
    /** Engagement bar text, A:BBB-CC (5.3.7.15.3). */
    readonly AO?: string;
    /** Guarded unit. */
    readonly AQ?: string;
    /** Special designator (NRT, SIG). */
    readonly AR?: string;
    /** Country; by default the trigraph of SIDC positions 28–30. */
    readonly AS?: string;
}

/** A color for a dynamic amplifier (5.3.7.13: they may be color-coded, figure 22). Default black. */
interface Colored {
    readonly color?: string;
}

/**
 * 5.3.7.13.1. Distances in meters on the ground, angles in degrees clockwise from true north. An
 * ellipse or a bearing box is centered on the object's last reported position, the symbol's own; a line
 * of bearing runs from it along the bearing for the range estimate, with dotted bearing error lines
 * `error` degrees either side, as long.
 */
export type AreaOfUncertainty = Colored &
    (
        | {readonly shape: 'ellipse'; readonly semiMajor: number; readonly semiMinor: number; readonly orientation: number}
        | {readonly shape: 'box'; readonly length: number; readonly width: number; readonly orientation: number}
        | {readonly shape: 'bearing'; readonly bearing: number; readonly range: number; readonly error?: number}
    );

/**
 * 5.3.7.13.2. The symbol stands at the dead reckoned position: a `line` is dotted from the last reported
 * position ([longitude, latitude]) to it; a `circle` is the farthest-on circle, dotted, `radius` meters
 * round the last reported position, where the symbol stands.
 */
export type DeadReckoningTrailer = Colored & ({readonly shape: 'line'; readonly from: readonly [number, number]} | {readonly shape: 'circle'; readonly radius: number});

/**
 * 5.3.7.13.4. From the center of the symbol's frame to the second object ([longitude, latitude] in
 * `to`). With `target`, the id of another symbol in the same `MilitaryCollection`, the collection keeps
 * `to` on that symbol as either moves, and the line ends on its frame's center; `to` stays its last known
 * position for anything that draws one feature alone (Leaflet, ArcGIS, a saved file). Without `target`
 * the host moves `to` itself. Solid unless `dotted`.
 */
export interface PairingLine extends Colored {
    readonly to: readonly [number, number];
    readonly target?: string;
    readonly dotted?: boolean;
}

/** The amplifiers drawn on the map in map units, not by `renderSymbol`. */
export const MAP_AMPLIFIERS = ['AH', 'AI', 'AK'] as const;

export type TextField = Exclude<keyof Amplifiers, 'Q' | 'AJ' | (typeof MAP_AMPLIFIERS)[number]>;

/** Table VI's maximum display lengths, for the text fields that state one. */
export const MAX_LENGTH: Readonly<Partial<Record<TextField, number>>> = {
    C: 19,
    F: 1,
    G: 20,
    H: 20,
    J: 2,
    K: 3,
    L: 1,
    M: 21,
    T: 30,
    T1: 30,
    // Table VI (p.22): "H1 Unlisted Point Information ... Alphanumeric - {1,3}".
    H1: 3,
    W1: 16,
    N: 3,
    AP: 6,
    AP1: 3,
    T2: 7,
    V: 24,
    W: 16,
    X: 16,
    Y: 16,
    Z: 9,
    AA: 9,
    AD: 5,
    AE: 3,
    AF: 12,
    AO: 10,
    AQ: 2,
    AR: 3,
    AS: 3,
};

/** One row of a column: the fields that share it, written in order with a space between. */
export type Row = readonly TextField[];

export interface Layout {
    /** Rows to the left of the frame, top to bottom, right-aligned against it. */
    readonly left: readonly Row[];
    /** Rows to the right, left-aligned. */
    readonly right: readonly Row[];
    /** Text above the frame, under the engagement bar (air and space write C there). */
    readonly top?: Row;
    /** Whether Q is the land form: an angled arrow from the bottom of the frame. */
    readonly land: boolean;
    /**
     * The fields drawn in or round the frame rather than in a column, that this figure has: AA inside the
     * frame, the engagement bar AO, the direction of movement Q, the speed leader AJ (Table VI's symbol
     * sets for each, and the placement figures). Default (a registered layout): all four.
     */
    readonly graphics?: readonly GraphicField[];
}

/** The fields a layout places outside its columns. */
export type GraphicField = 'AA' | 'AO' | 'Q' | 'AJ';

/**
 * The placement figures, by frame shape (Table A-LX). `graphics` follows Table VI: AA set 10 (Figures E-3
 * and E-5 place it); AO sets 01, 05, 10, 30, 35; AJ sets 01, 02, 30, 35 ("Land units and equipment use the
 * Direction of Movement and Speed amplifiers"), and the activities of Figure I-2; Q every dimension but
 * cyberspace (5.3.7.9: an arrow from the frame's bottom for land, "for all other symbols" from the center).
 */
export const LAYOUTS: Readonly<Record<string, Layout>> = {
    // C-2 space and D-3 air: W, AR, AD to the left; AS, T/Y, V/AF, P/X/Z, G/H/J to the right; C over the frame.
    '1': {left: [['W'], ['AR'], ['AD']], right: [['AS'], ['T', 'Y'], ['V', 'AF'], ['P', 'X', 'Z'], ['G', 'H', 'J']], top: ['C'], land: false, graphics: ['AO', 'Q']},
    '2': {left: [['W'], ['AR'], ['AD']], right: [['AS'], ['T', 'Y'], ['V', 'AF'], ['P', 'X', 'Z'], ['G', 'H', 'J']], top: ['C'], land: false, graphics: ['AO', 'Q', 'AJ']},
    // E-3 land unit.
    '3': {left: [['W'], ['X', 'Y'], ['V', 'AD', 'AE'], ['C', 'T'], ['Z']], right: [['F', 'AS'], ['G', 'AQ'], ['H', 'AF'], ['M'], ['J', 'K', 'L', 'P']], land: true, graphics: ['AA', 'AO', 'Q']},
    // E-4 land equipment.
    '4': {left: [['W'], ['X', 'Y'], ['V', 'AD', 'AE'], ['C', 'T'], ['Z']], right: [['AS'], ['G', 'AQ'], ['H', 'AF'], ['J', 'K', 'L', 'P']], land: true, graphics: ['Q']},
    // E-5 land installation.
    '5': {left: [['W'], ['X', 'Y'], ['C', 'AE'], ['T']], right: [['AS'], ['G', 'AQ'], ['H'], ['M'], ['J', 'K', 'P']], land: true, graphics: ['AA', 'Q']},
    // F-2 dismounted individual.
    '6': {left: [['W'], ['X', 'Y'], ['V', 'AF'], ['T'], ['Z']], right: [['AS'], ['G'], ['H'], ['M'], ['J', 'K', 'P']], land: true, graphics: ['Q']},
    // H-3 sea subsurface.
    '7': {left: [['AR'], ['X']], right: [['AS'], ['T'], ['V'], ['P'], ['G', 'H'], ['Y', 'Z']], land: false, graphics: ['AO', 'Q', 'AJ']},
    // I-2 activities: the third row on the left is empty.
    '8': {left: [['W'], ['Y'], [], ['C']], right: [['AS'], ['T'], ['G'], ['H'], ['J']], land: false, graphics: ['Q', 'AJ']},
    // K-2 cyberspace.
    '9': {left: [['W'], ['Y'], ['V'], ['T']], right: [['F', 'AS'], ['G'], ['H'], ['M'], ['K', 'L']], land: false, graphics: []},
    // G-2 sea surface.
    A: {left: [['AQ', 'AR']], right: [['AS'], ['T'], ['V'], ['P'], ['G', 'H'], ['Y', 'Z']], land: false, graphics: ['AO', 'Q', 'AJ']},
    // Unknown dimension: no figure of its own; the land unit's, and every graphic field.
    '0': {left: [['W'], ['X', 'Y'], ['V', 'AD', 'AE'], ['C', 'T'], ['Z']], right: [['F', 'AS'], ['G', 'AQ'], ['H', 'AF'], ['M'], ['J', 'K', 'L', 'P']], land: false, graphics: ['AA', 'AO', 'Q', 'AJ']},
};

export interface TextStyle {
    readonly color: string;
    readonly font: string;
    /** A halo around the text, in part units; 0 for none. */
    readonly halo: number;
    readonly haloColor: string;
    /** A font weight (bold), where the text matches a drawing's own. */
    readonly weight?: string;
}

/** Height of a column row and its text, in part units: the octagon holds five rows. */
export const ROW = 49;
export const FONT_SIZE = 40;
export const GAP = 14;

/** A rough advance width for a sans-serif string, in part units, to size the output and place right-aligned text. */
export function textWidth(s: string, size = FONT_SIZE): number {
    let w = 0;
    for (const ch of s) w += /[MW@%]/.test(ch) ? 0.85 : /[A-Z0-9#&]/.test(ch) ? 0.68 : /[il.,:;|!'1]/.test(ch) ? 0.3 : ch === ' ' ? 0.3 : 0.55;
    return w * size;
}

/**
 * Text written into the SVG: markup escaped, and what XML 1.0 forbids dropped (control characters other
 * than tab, line feed and carriage return, and a lone half of a surrogate pair).
 */
function escapeText(s: string): string {
    return s
        // eslint-disable-next-line no-control-regex -- the control characters are what is removed
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

/** A value cut to `max` characters, counted as characters (code points), so a pair is never split. */
export function cutText(v: string, max: number): string {
    const chars = Array.from(v);
    return chars.length > max ? chars.slice(0, max).join('') : v;
}

/** A value's length in characters (code points), as Table VI counts them. */
export const textLength = (v: string): number => Array.from(v).length;

/**
 * One line of text, with its halo when asked. Text outside the frame is marked `data-halo`: on a map it
 * keeps the label halo it needs to be read over the map, where text inside the frame needs none.
 */
export function textSvg(x: number, baseline: number, text: string, anchor: 'start' | 'middle' | 'end', style: TextStyle, size = FONT_SIZE, outside = true): string {
    const attrs = `x="${round(x)}" y="${round(baseline)}" font-family="${style.font}" font-size="${size}"${style.weight ? ` font-weight="${style.weight}"` : ''} text-anchor="${anchor}"`;
    // Marked, so the renderer can draw every halo before any text: a halo drawn after the row above would
    // paint over that row's descenders.
    const halo = style.halo > 0 ? `<text ${attrs} fill="none" stroke="${style.haloColor}" stroke-width="${round(style.halo)}" stroke-linejoin="round" data-text-halo="true">${escapeText(text)}</text>` : '';
    return `${halo}<text ${attrs} fill="${style.color}" stroke="none"${outside ? ' data-halo="true"' : ''}>${escapeText(text)}</text>`;
}

/** The text of a row: its fields' values joined by spaces, each cut to its Table VI length. */
export function rowText(row: Row, values: Readonly<Partial<Record<TextField, string>>>, problems: string[]): string {
    const parts: string[] = [];
    for (const field of row) {
        let v = values[field];
        if (v === undefined || v.trim() === '') continue;
        const max = MAX_LENGTH[field];
        if (max && textLength(v) > max) {
            problems.push(`field ${field} is longer than Table VI's ${max} character${max === 1 ? '' : 's'}; cut`);
            v = cutText(v, max);
        }
        parts.push(v);
    }
    return parts.join(' ');
}

const round = (v: number) => Math.round(v * 100) / 100;

/** One value a field may take, with what it means. */
export interface AmplifierValue {
    readonly value: string;
    readonly label: string;
}

/** What Table VI says a text field holds: its title, its list of values where it gives one, its format. */
export interface AmplifierSpec {
    readonly title: string;
    /** Table VI's list of values: the field takes one of these and nothing else. */
    readonly values?: readonly AmplifierValue[];
    /** Table VI's format, as a pattern a whole value must match. */
    readonly pattern?: RegExp;
    /** The format in words, for a person typing it: Table VI's own notation and an example. */
    readonly format?: string;
}

const MONTHS = '(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)';
const RELIABILITY = ['A completely reliable', 'B usually reliable', 'C fairly reliable', 'D not usually reliable', 'E unreliable', 'F reliability cannot be judged'];
const CREDIBILITY = ['1 confirmed by other sources', '2 probably true', '3 possibly true', '4 doubtfully true', '5 improbable', '6 truth cannot be judged'];
// Table VI's DDHHMMSSZMONYYYY, and 5.3.7.8's short form DDHHMMZMONYY.
const DTG: AmplifierSpec = {
    title: 'Date-time group',
    pattern: new RegExp(String.raw`^(\d{6}(\d{2})?[A-Z]${MONTHS}(\d{4}|\d{2})|O/O)$`),
    format: 'DDHHMM[SS]ZMONYYYY (or YY), or O/O for on order: 141200ZNOV2026',
};

/**
 * Table VI (amplifier field definitions), for the text fields: titles, lists of values and formats.
 * A field with no list and no format is free text within its length (MAX_LENGTH).
 */
export const AMPLIFIER_SPECS: Readonly<Partial<Record<TextField, AmplifierSpec>>> = {
    C: {title: 'Quantity', pattern: /^\d{1,9}( [A-Z]+)?$/, format: 'a number, then a space and its unit if any: 350 BEDS'},
    F: {
        title: 'Reinforced or reduced',
        values: [
            {value: '+', label: '+ reinforced'},
            {value: '-', label: '- reduced'},
            {value: '±', label: '± reinforced and reduced'},
        ],
    },
    G: {title: 'Staff comments'},
    H: {title: 'Additional information'},
    H1: {title: 'Unlisted point information', format: 'up to three letters'},
    J: {
        title: 'Evaluation rating',
        values: RELIABILITY.flatMap((r) => CREDIBILITY.map((c) => ({value: r[0] + c[0], label: `${r[0]}${c[0]}: ${r.slice(2)}, ${c.slice(2)}`}))),
    },
    K: {
        title: 'Combat effectiveness',
        values: [
            {value: 'FO', label: 'FO fully operational'},
            {value: 'SO', label: 'SO substantially operational'},
            {value: 'MO', label: 'MO marginally operational'},
            {value: 'NO', label: 'NO not operational'},
            {value: 'UNK', label: 'UNK unknown'},
        ],
    },
    L: {title: 'Signature equipment', values: [{value: '!', label: '! detectable electronic signature'}]},
    M: {title: 'Higher formation'},
    P: {
        title: 'IFF/SIF/AIS',
        // Table VI (p.24) and Table G-II: on a sea surface track P carries AIS, "AIS IMO:XXXXXX".
        pattern: /^((MODE ?)?(1:[0-7][0-3]|2:[0-7]{4}|3:[0-7]{4}|5:[0-3][0-9A-F]{3}|S:[0-9A-Z]{6})|(AIS )?(IMO|MMSI):\d{6,9})$/,
        format: 'a mode and its code: 1:## (octal, last digit 0-3), 2:#### or 3:#### (octal), 5:#### (hexadecimal, first digit 0-3), S:XXXXXX; or AIS IMO:#######',
    },
    T: {title: 'Unique designation'},
    T1: {title: 'Second unique designation'},
    V: {title: 'Type', format: 'the equipment type: AH-64'},
    W: DTG,
    W1: {...DTG, title: 'Date-time group (end)'},
    X: {
        title: 'Altitude or depth',
        // Table VI, and 5.3.7.6.1-3: a flight level (FL 290), a depth (-3576FT AMSL), a pressure setting (QNE, QFE, QNH).
        pattern: /^(MSL|GL|QNE|QFE|QNH|FL ?\d{1,3}|-?\d{1,6}(\.\d+)? ?(FT|M|KM|SM|DM) ?(AGL|AMSL|BMSL|HAE))$/,
        format: 'MSL or GL, a flight level FL###, a pressure setting (QNE, QFE, QNH), or a height ###### UU BBBB (FT, M, KM, SM, DM; AGL, AMSL, BMSL, HAE): 9000FTAMSL',
    },
    Y: {title: 'Location', format: 'degrees and decimal minutes, MGRS or GARS'},
    // 5.3.7.7's own examples: 220KPH, 18.75 KTS, 974.5MPS.
    Z: {title: 'Speed', pattern: /^\d{1,9}(\.\d+)? ?(KPH|KPS|MPH|MPS|NMH|KTS)$/, format: 'a number and KPH, KPS, MPH, MPS, NMH or KTS: 45 KTS'},
    AA: {title: 'Special C2 headquarters', format: 'the command’s name: SHAPE, CJTF'},
    AD: {
        title: 'Platform type',
        values: [
            {value: 'ELNOT', label: 'ELNOT electronic intelligence notation'},
            {value: 'CENOT', label: 'CENOT communications emitter notation'},
        ],
    },
    AE: {title: 'Equipment teardown time', pattern: /^\d{1,3}$/, format: 'minutes, up to three digits'},
    AF: {title: 'Common identifier', format: 'a common name: HAWK'},
    // 5.3.7.15.3: A is R (remote), B (both) or nothing (local); BBB a Table XII stage of up to three characters
    // (ASN, CF, M<T); CC a Table XIII weapon or asset of up to two letters, or the number of engagements (02).
    // Figure 26 also writes a stage alone (MBE).
    AO: {title: 'Engagement bar', pattern: /^((?:[RB]?:)?(?:[A-Z]{2,3}|M<T)-(?:[A-Z]{1,2}|\d{2})|[A-Z]{2,3})$/, format: 'A:BBB-CC: R remote, B both or nothing local; the stage (ENG, CF, MLT); the weapon (GN, M) or the number of engagements (5.3.7.15.3): R:ENG-GN'},
    AP: {title: 'Target number', pattern: /^[A-Z]{2}\d{4}$/, format: 'two letters and four digits: AB1234'},
    AP1: {title: 'Target number extension', pattern: /^-?\d{2,3}$/, format: 'two or three digits, written after AP: AB1234-01'},
    T2: {title: 'Controlling headquarters', format: 'the establishing headquarters, up to 7 characters'},
    AQ: {title: 'Guarded unit', values: [{value: 'BG', label: 'BG guarded unit'}]},
    AR: {
        title: 'Special designator',
        values: [
            {value: 'NRT', label: 'NRT non-real time'},
            {value: 'SIG', label: 'SIG tactically significant track'},
        ],
    },
    AS: {title: 'Country', format: 'a GENC three-letter code'},
};

let trigraphs: Set<string> | undefined;
/** The GENC trigraphs AS takes, read once. */
const GENC_TRIGRAPHS = (): Set<string> => (trigraphs ??= new Set(GENC_COUNTRIES.map((c) => c[1])));

/**
 * Whether a value is one Table VI allows for a field, and if not why: one of its list of values, its
 * format, its length; a country (AS) is a GENC trigraph.
 */
export function validateAmplifier(field: string, value: string, context: {readonly point?: boolean} = {}): string | undefined {
    if (typeof value !== 'string') return `${field} is text, not ${value === null ? 'null' : typeof value}`;
    if (value === '') return undefined;
    const spec = AMPLIFIER_SPECS[field as TextField];
    // Appendix L's pins take a T1 of at most 7 (Table VI); elsewhere 30.
    const max = context.point && field === 'T1' ? 7 : MAX_LENGTH[field as TextField];
    if (spec?.values && !spec.values.some((v) => v.value === value)) return `${field} (${spec.title}) is one of ${spec.values.map((v) => v.value).join(', ')}`;
    if (max && textLength(value) > max) return `${field}${spec ? ` (${spec.title})` : ''} is at most ${max} characters`;
    if (spec?.pattern && !spec.pattern.test(value)) return `${field} (${spec.title}) is ${spec.format ?? 'not in its Table VI format'}`;
    if (field === 'AS' && !GENC_TRIGRAPHS().has(value)) return 'AS (Country) is a GENC three-letter country code';
    return undefined;
}
