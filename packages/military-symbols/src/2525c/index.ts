/**
 * @zaes/military-symbols/2525c — MIL-STD-2525C letter codes, drawn with 2525C's own frames, fills and
 * icons. Call `use2525C()` once; `renderSymbol` then takes 15-character letter codes.
 *
 * A letter code is converted to its 2525D code (`convert2525C` in `@zaes/sidc/2525c`) for what the two
 * versions share: identity colors, status, headquarters / task force / dummy, echelon, mobility,
 * country and the amplifier layout. The frame, fill and icon are 2525C's (`parts2525c.ts`). A code with
 * no 2525C drawing is drawn as 2525D draws it, and says so.
 *
 * @module @zaes/military-symbols/2525c
 */
import {convert2525C} from '@zaes/sidc/2525c';
import {use2525D} from '../2525d/index.js';
import {PARTS_2525D} from '../2525d/parts2525d.js';
import type {Part} from '../parts/types.js';
import {refreshExtensions} from '../extensions.js';
import {registerLetterConverter, type LetterDrawing, type LetterStandard} from '../render.js';
import {GLYPHS_2525C, ICONS_2525C, POINTS_2525C, UNFRAMED_2525C} from './parts2525c.js';

export {GLYPHS_2525C, ICONS_2525C, POINTS_2525C};

type Group = 'U' | 'F' | 'N' | 'H';

/**
 * Position 2 to the frame family (2525C Table A-I, 5.3.1): pending and unknown take the unknown frame,
 * assumed friend and friend the friend frame, suspect and hostile the hostile frame; exercise
 * identities the frame of their counterpart, and joker and faker the friend frame (filled hostile).
 */
const GROUP: Readonly<Record<string, Group>> = {
    P: 'U', U: 'U', G: 'U', W: 'U',
    A: 'F', F: 'F', M: 'F', D: 'F', J: 'F', K: 'F',
    N: 'N', L: 'N',
    S: 'H', H: 'H',
};

/** The fill glyph of each 2525C frame (outline + 1, dashed outline + 2), by frame family. */
const FRAME: Readonly<Record<'land' | 'equipment' | 'air' | 'space' | 'surface' | 'subsurface', Readonly<Record<Group, number>>>> = {
    land: {U: 800, F: 803, N: 809, H: 806},
    equipment: {U: 800, F: 812, N: 809, H: 806},
    surface: {U: 800, F: 812, N: 809, H: 806},
    air: {U: 825, F: 819, N: 822, H: 816},
    space: {U: 849, F: 843, N: 846, H: 840},
    subsurface: {U: 837, F: 831, N: 834, H: 828},
};

const ICON_COLUMN: Readonly<Record<Group, number>> = {U: 0, F: 1, N: 2, H: 3};

/**
 * The uncertain identities, framed by a continuous outline of alternating black and white dashes in every
 * dimension when present (2525C Table I: pending, assumed friend, suspect; Table II: exercise pending and
 * exercise assumed friend; APP-6(B) 0210.a(1) and Figure 2: "one dot black and one dot white"). Planned is
 * the dashed outline whatever the identity (2525C 5.3.1.4, Table III; APP-6(B) Figure 4).
 */
const UNCERTAIN = new Set(['P', 'A', 'S', 'G', 'M']);

/** The letter standards whose documents draw that outline (2525B marks uncertainty with question marks instead: `questionMarks`). */
const UNCERTAIN_OUTLINE: ReadonlySet<string> = new Set(['2525C', 'APP-6B']);

/**
 * Emergency management (2525C Appendix G): which operations and infrastructure symbols are drawn as
 * equipment and which as installations, matched on the category and function ID (positions 3, 5-10).
 * The rest are drawn in the land unit frame; natural events have none.
 */
const EMS_EQUIPMENT = /^(OAB|OAE|OAF|OBB|OCB|OCC|ODB|OD.B|OE.|FBA|FMA|FMC)-*$/;
const EMS_INSTALLATION = /^(ODC-|OD.C|ODK|OA[CDGJKLM]|OB[CEFGHIKL]|OC[DE]|F)/;

/**
 * Which frame a 2525C symbol takes, or none (an unframed symbol). `spaceAsAir`: a standard whose space
 * frames are its air frames (2525B; 2525C added the black top).
 */
function frameOf(code: string, spaceAsAir = false): {kind: keyof typeof FRAME; installation: boolean} | undefined {
    const [scheme, , dimension] = code;
    const fn = code.slice(4, 10);
    if (scheme === 'S' || scheme === 'I') {
        switch (dimension) {
            case 'P': return {kind: spaceAsAir ? 'air' : 'space', installation: false};
            case 'A': return {kind: 'air', installation: false};
            case 'S': return {kind: 'surface', installation: false};
            case 'U': return {kind: 'subsurface', installation: false};
            case 'Z': return {kind: 'surface', installation: false};
            case 'G':
                // Signals intelligence on the ground is equipment (2525C Appendix D).
                if (scheme === 'I' || fn[0] === 'E') return {kind: 'equipment', installation: false};
                return {kind: 'land', installation: fn[0] === 'I'};
            case 'F': return {kind: 'land', installation: false};
            default: return undefined;
        }
    }
    if (scheme === 'O') return {kind: code[2] === 'I' && fn === 'T-----' ? 'equipment' : 'land', installation: false};
    if (scheme === 'E') {
        if (dimension === 'N') return undefined;
        const cf = dimension + fn;
        if (EMS_EQUIPMENT.test(cf)) return {kind: 'equipment', installation: false};
        return {kind: 'land', installation: EMS_INSTALLATION.test(cf)};
    }
    return undefined;
}

/**
 * Another letter-code standard drawn with the same fonts through its own mappings (2525B): its rows that
 * differ from 2525C's or that it alone has, its glyphs 2525C does not use, and the 2525C keys it lacks.
 */
export interface LetterVariant {
    readonly icons: Readonly<Record<string, readonly [string, string, string, string, string, string, string]>>;
    readonly points: Readonly<Record<string, readonly [string, string]>>;
    readonly glyphs: Readonly<Record<string, Part>>;
    readonly absentIcons: ReadonlySet<string>;
    readonly absentPoints: ReadonlySet<string>;
    /**
     * A standard whose codes differ (APP-6(B) codes its graphics in other categories): the code of the
     * same symbol in the standard these tables draw, with what the translation could not keep.
     */
    readonly translate?: (code: string) => {readonly code: string; readonly problems: readonly string[]};
    /**
     * Sea mines and underwater decoys drawn with no frame, the mine as large as the frame and filled in
     * the identity's color (APP-6(B)), not 2525C's outline frame round a colored mine.
     */
    readonly unframedMines?: boolean;
    /** Other symbols the standard draws with no frame, drawn from its own traced glyphs (keys as `icons`'). */
    readonly unframedKeys?: ReadonlySet<string>;
    /**
     * The keys (positions 1, 3, 5-10) the standard defines, read from its document: a code outside them is
     * drawn as 2525C draws it, and says so.
     */
    readonly defined?: ReadonlySet<string>;
    /** Symbols the standard draws with no frame, with their width as a fraction of the subsurface frame's. */
    readonly unframed?: Readonly<Record<string, number>>;
    /** Space frames drawn as the air frames, with no black top (2525B). */
    readonly spaceAsAir?: boolean;
    /**
     * The installation indicator drawn only when position 11 is H (2525B: "this indicator appears in modifier
     * field AC and is not part of the basic symbol"), not for every installation.
     */
    readonly installationIndicator?: boolean;
    /**
     * Uncertainty shown by question marks, not a black and white outline (2525B 5.3.1.1, Tables I and II): "?" in
     * field E of an assumed friend's or suspect's frame, and centered in a pending frame.
     */
    readonly questionMarks?: boolean;
}

/** A part scaled by `k` about its own center, the center moved to (cx, cy). */
function scaled(p: Part, k: number, cx: number, cy: number): Part {
    const [x, y, w, h] = p;
    const r = (v: number) => Math.round(v * 100) / 100;
    const ox = x + w / 2;
    const oy = y + h / 2;
    return [r(cx - (w * k) / 2), r(cy - (h * k) / 2), r(w * k), r(h * k), `<g transform="translate(${r(cx)} ${r(cy)}) scale(${r(k)}) translate(${r(-ox)} ${r(-oy)})">${p[4]}</g>`];
}

/** The entry that loads each letter standard, for the problem a code read as one not loaded gets. */
const ENTRY: Readonly<Record<LetterStandard, string>> = {'2525C': 'use2525C(), in @zaes/military-symbols/2525c', '2525B': 'use2525B(), in @zaes/military-symbols/2525b', 'APP-6B': 'useAPP6B(), in @zaes/military-symbols/app6b'};

const variants: Partial<Record<LetterStandard, LetterVariant>> = {};

/** Adds a letter-code standard's drawings (the `/2525b` entry calls this). */
export function registerLetterVariant(standard: Exclude<LetterStandard, '2525C'>, variant: LetterVariant): void {
    if (variants[standard] === variant) return;
    variants[standard] = variant;
    refreshExtensions();
}

/** A code's row in a glyph table, or its nearest listed parent's. */
function rowOf<T>(lookup: (key: string) => T | undefined, code: string): {row: T; functionId: string} | undefined {
    let fn = code.slice(4, 10);
    for (;;) {
        const row = lookup(code[0] + code[2] + fn);
        if (row) return {row, functionId: fn};
        const last = fn.replace(/-+$/, '').length - 1;
        if (last < 0) return undefined;
        fn = `${fn.slice(0, last)}-${fn.slice(last + 1)}`;
    }
}

const bars = new Map<string, Part | undefined>();
/** 2525D's installation bar for an identity, as drawn on its set-20 frame: [x, y, width, height, svg]. */
function installationBar(identity: string): Part | undefined {
    if (!bars.has(identity)) {
        const frame = PARTS_2525D[`0_${identity}20_0`];
        const rect = frame && /<rect height="([\d.]+)"[^>]*width="([\d.]+)" x="([\d.]+)" y="([\d.]+)"\/>/.exec(frame[4]);
        bars.set(identity, rect ? [Number(rect[3]), Number(rect[4]), Number(rect[2]), Number(rect[1]), `<rect x="${rect[3]}" y="${rect[4]}" width="${rect[2]}" height="${rect[1]}"/>`] : undefined);
    }
    return bars.get(identity);
}

/** Arial Bold's advance widths (ems) of the letters 2525B writes in a frame. */
const BOLD_WIDTH: Readonly<Record<string, number>> = {'?': 0.611, F: 0.611, N: 0.722, H: 0.722};

/**
 * Bold letters centered in a frame's fill, half its height, narrower if they would fill more than 0.7 of its
 * width (2525B Table I: "?" in a pending frame; ?F, ?H, F, N, H in the unknown dimension's).
 */
function centeredMark(fill: Part, text = '?'): Part {
    const r = (v: number) => Math.round(v * 100) / 100;
    const em = [...text].reduce((w, ch) => w + (BOLD_WIDTH[ch] ?? 0.667), 0);
    const cap = Math.min(fill[3] * 0.5, (0.7 * fill[2] * 0.716) / em);
    const size = cap / 0.716;
    const cx = fill[0] + fill[2] / 2;
    const base = fill[1] + fill[3] / 2 + cap / 2;
    const width = em * size;
    return [r(cx - width / 2), r(base - cap), r(width), r(cap), `<text font-family="Arial, Helvetica, sans-serif" font-size="${r(size)}" font-weight="bold" text-anchor="middle" x="${r(cx)}" y="${r(base)}">${text}</text>`];
}

/**
 * 2525B's unknown battle dimension (Table I, column Z; Table II): every identity in the unknown frame, filled in
 * its own color, its identity written in it ("The letter F centered in the Unknown frame identifies the symbol as
 * Friendly... When a question mark precedes the F... Assumed Friend", 5.3.1.1), and U in field E.
 */
const UNKNOWN_DIMENSION_LETTERS: Readonly<Record<string, string>> = {P: '?', G: '?', F: 'F', D: 'F', N: 'N', L: 'N', H: 'H', A: '?F', M: '?F', S: '?H', J: 'H', K: 'H'};

/** A bar part moved to sit on a frame whose top is `top`. */
function barOn(bar: Part, top: number): Part {
    const y = Math.round((top - bar[3]) * 100) / 100;
    return [bar[0], y, bar[2], bar[3], bar[4].replace(/ y="[\d.]+"/, ` y="${y}"`)];
}

/**
 * 2525C's own drawing of a letter code, given the 2525D code it converts to; undefined when 2525C has none.
 * With a variant (2525B), that standard's rows and glyphs come first; a code it lacks is drawn as 2525C
 * draws it, and says so.
 */
export function drawing2525C(code: string, converted: string, variant?: {name: string; tables: LetterVariant; original?: string}): {drawing?: LetterDrawing; problems: string[]} {
    const problems: string[] = [];
    const upper = code.trim().toUpperCase();
    const v = variant?.tables;
    const glyph = (key: string): Part | undefined => v?.glyphs[key] ?? GLYPHS_2525C[key];
    const iconRow = (key: string) => v?.icons[key] ?? ICONS_2525C[key];
    const key = upper[0] + upper[2] + upper.slice(4, 10);
    const group = GROUP[upper[1]] ?? 'U';
    const planned = upper[3] === 'A';

    // Point control measures (Appendix B) and natural events (Appendix G): one glyph each, present or
    // planned, anchored on the point; no frame.
    if (upper[0] === 'G' || (upper[0] === 'E' && upper[2] === 'N')) {
        // Exact codes only: a parent of a line or an area can be a point.
        // A variant's own point under its own code first (two of its codes can draw as one 2525C point).
        const own = variant?.original ? variant.original[0] + variant.original[2] + variant.original.slice(4, 10) : undefined;
        const row = (own ? v?.points[own] : undefined) ?? v?.points[key] ?? POINTS_2525C[key];
        const part = row && glyph(`p${row[planned ? 1 : 0]}`);
        // A tactical graphic with no point glyph is a line or an area, which this library does not draw;
        // the 2525D code says so.
        if (!part) return {problems: upper[0] === 'G' ? [] : [`no 2525C drawing for ${upper.slice(0, 10)}: drawn as 2525D draws it`]};
        if (variant && (v?.absentPoints.has(key) || (v?.defined && !v.defined.has(key)))) problems.push(`${upper.slice(0, 10)} is not a ${variant.name} symbol: drawn as 2525C draws it`);
        return {drawing: {icons: [{part}]}, problems};
    }

    const frame = frameOf(upper, v?.spaceAsAir);
    const found = rowOf(iconRow, upper);
    if (variant && ((found && v?.absentIcons.has(upper[0] + upper[2] + found.functionId)) || (v?.defined && !v.defined.has(key)))) problems.push(`${upper.slice(0, 10)} is not a ${variant.name} symbol: drawn as 2525C draws it`);
    // A frame with no icon: the root of a dimension, or the special C2 headquarters (its name, field AA,
    // is written in the frame; the staff is the 2525D code's headquarters).
    // Or a code with no listed parent, which the converter draws as its dimension's root (entity 000000).
    const toRoot = !found && converted.slice(10, 16) === '000000';
    const root = upper.slice(4, 10) === '------' || toRoot || (upper[0] === 'S' && upper[2] === 'G' && upper.slice(4, 10) === 'UH----');
    if (!found && !(root && frame)) return {problems: [`no 2525C drawing for ${upper.slice(0, 10)}: drawn as 2525D draws it`]};
    if (toRoot && upper.slice(4, 10) !== '------') problems.push(`no 2525C drawing for ${upper.slice(0, 10)}: drawn as its dimension's frame`);
    if (found && found.functionId !== upper.slice(4, 10)) problems.push(`no 2525C drawing for function ID ${upper.slice(4, 10)}: drawn as ${found.functionId}`);

    // A symbol drawn with no frame (2525C's diver; 2525B's sea mines, decoy and diver, "Framed: UF"), at the
    // width its plate gives it, as a fraction of the subsurface frame's; APP-6(B)'s sea mines and underwater
    // decoys, as large as the frame. Filled in the identity's color: 2525C's row gives the glyph that fills it.
    const foundKey = found ? upper[0] + upper[2] + found.functionId : '';
    // (APP-6(B), which draws its own mines and decoys from its plates, keeps its frames otherwise.)
    const unframedWidth = found ? (v?.unframed ? v.unframed[foundKey] : v?.unframedMines ? undefined : UNFRAMED_2525C[foundKey]) : undefined;
    if (found && (unframedWidth || v?.unframedKeys?.has(foundKey) || (v?.unframedMines && upper[0] === 'S' && upper[2] === 'U' && /^(WM|WD)/.test(upper.slice(4))))) {
        // A mine the variant draws itself (traced in the frame's place): its lines over its fill.
        if (found.row[0].startsWith('A')) {
            const lines = glyph(`g${found.row[ICON_COLUMN[group]]}`);
            const body = found.row[5] ? glyph(`g${found.row[5]}`) : undefined;
            if (lines) return {drawing: {icons: [...(body ? [{part: body, color: 'fill'}] : []), {part: lines}]}, problems};
        }
        const frameFill = frame ? glyph(`g${FRAME[frame.kind][group]}`) : undefined;
        const c = ICONS_2525C[upper[0] + upper[2] + found.functionId] ?? found.row;
        const outline = glyph(`g${found.row[ICON_COLUMN[group]]}`);
        const inside = c[5] ? glyph(`g${c[5]}`) : undefined;
        if (outline) {
            const subsurface = glyph(`g${FRAME.subsurface.F}`);
            const drawn = inside ? Math.max(outline[0] + outline[2], inside[0] + inside[2]) - Math.min(outline[0], inside[0]) : outline[2];
            const k = unframedWidth && subsurface ? (unframedWidth * subsurface[2]) / drawn : frameFill ? (0.9 * frameFill[2]) / (inside ?? outline)[2] : 2;
            const cx = frameFill ? frameFill[0] + frameFill[2] / 2 : 306;
            const cy = frameFill ? frameFill[1] + frameFill[3] / 2 : 396;
            // The outline is drawn about the same center as its fill glyph, so both move together.
            const ref = inside ?? outline;
            const at = (p: Part): Part => {
                const s = scaled(ref, k, cx, cy);
                const dx = (p[0] + p[2] / 2 - (ref[0] + ref[2] / 2)) * k;
                const dy = (p[1] + p[3] / 2 - (ref[1] + ref[3] / 2)) * k;
                return scaled(p, k, s[0] + s[2] / 2 + dx, s[1] + s[3] / 2 + dy);
            };
            // The fill glyph's contours all filled (non-zero): the mine's body is solid, its details drawn
            // over it by the outline glyph.
            const solid = (p: Part): Part => [p[0], p[1], p[2], p[3], p[4].replace(/ fill-rule="evenodd"/g, '')];
            return {drawing: {icons: [...(inside ? [{part: solid(at(inside)), color: 'fill'}] : []), {part: at(outline)}]}, problems};
        }
    }

    let framePart: LetterDrawing['frame'];
    const unknownDimension = !!v?.questionMarks && upper[0] === 'S' && upper[2] === 'Z';
    if (frame) {
        const base = FRAME[frame.kind][unknownDimension ? 'U' : group];

        // Sea mines and decoys (2525C Appendix A): the subsurface frame is an outline in the
        // identity's color, unfilled, around the colored mine; so are the environmental and dive report
        // locations and unexploded ordnance (SUE, SUV, SUX), which the plates draw the same way.
        const mine = upper[0] === 'S' && upper[2] === 'U' && /^(WM|WDM|[EVX]-{5})/.test(upper.slice(4));
        const fill = glyph(`g${base}`);
        // A planned frame is its solid outline drawn white with the planned dashes over it, so its gaps are
        // white across the line, as the uncertain identities' black and white outline is drawn.
        const line = glyph(`g${base + (planned && mine ? 2 : 1)}`);
        if (fill && line) {
            const bar = frame.installation && (!v?.installationIndicator || upper[10] === 'H') ? installationBar(converted[3]) : undefined;
            const dashes = planned
                ? mine
                    ? undefined
                    : glyph(`g${base + 2}`)
                : !mine && UNCERTAIN.has(upper[1]) && UNCERTAIN_OUTLINE.has(variant?.name ?? '2525C')
                  ? glyph(`g${base + 1}u`)
                  : undefined;
            const mark = unknownDimension ? 'U' : v?.questionMarks && 'AMS'.includes(upper[1]) ? '?' : undefined;
            framePart = {fill, line, ...(bar ? {bar: barOn(bar, line[1])} : {}), ...(mine ? {outlineOnly: true} : {}), ...(dashes ? {dashes} : {}), ...(mark ? {mark} : {})};
        }
    }
    const icons: {part: Part; color?: string}[] = [];
    if (unknownDimension && framePart) {
        const letters = UNKNOWN_DIMENSION_LETTERS[upper[1]];
        if (letters) icons.push({part: centeredMark(framePart.fill, letters)});
        return {drawing: {frame: framePart, icons}, problems};
    }
    if (found) {
        const [, , , , color1, second, color2] = found.row;
        // The colored second glyph goes under the first (its color fills the first's outline).
        const extra = second ? glyph(`g${second}`) : undefined;
        if (extra) icons.push({part: extra, ...(color2 ? {color: color2} : {})});
        const first = glyph(`g${found.row[ICON_COLUMN[group]]}`);
        if (first) icons.push({part: first, ...(color1 ? {color: color1} : {})});
    }
    // 2525B: "A question mark centered in an 'Unknown' frame indicates that identification has not been
    // determined and affiliation is Pending" (5.3.1.1; Tables I and II draw it in frames with no icon).
    // With an icon in the middle, pending's "?" goes in field E, as an assumed friend's does: pending and unknown
    // share the quatrefoil, and with nothing else they could not be told apart.
    if (v?.questionMarks && framePart && 'PG'.includes(upper[1])) {
        if (!icons.length) icons.push({part: centeredMark(framePart.fill)});
        else framePart = {...framePart, mark: '?'};
    }
    return {drawing: {...(framePart ? {frame: framePart} : {}), icons}, problems};
}

let loaded = false;

/** Loads 2525C letter codes (and 2525D's drawings, for the marks the two share) into `renderSymbol`. Idempotent. */
export function use2525C(): void {
    use2525D();
    if (loaded) return;
    loaded = true;
    registerLetterConverter((given, standard) => {
        const tables = standard === '2525C' ? undefined : variants[standard];
        const translated = tables?.translate?.(given.trim().toUpperCase());
        const code = translated?.code ?? given;
        const result = convert2525C(code);
        if (!result.ok) return {problems: [...(translated?.problems ?? []), ...result.problems.map((p) => `position ${p.position}: ${p.message}`)]};
        const own = drawing2525C(code, result.sidc, tables ? {name: standard, tables, original: given.trim().toUpperCase()} : undefined);
        if (translated) own.problems.unshift(...translated.problems);
        if (standard !== '2525C' && !tables) own.problems.unshift(`a ${standard} letter code: call ${ENTRY[standard]}, to draw it as ${standard} does; drawn as 2525C draws it`);
        // With 2525C's own drawing, the crosswalk's parent fallback is not what is drawn.
        const converted = result.problems
            .filter((p) => !(own.drawing && result.matched && p.position === 5))
            .map((p) => `position ${p.position}: ${p.message}`);
        return {sidc: result.sidc, problems: [...converted, ...own.problems], ...(own.drawing ? {drawing: own.drawing} : {})};
    });
}
