/**
 * Draws a single-point symbol from a 2525D/E SIDC as an SVG string, by MIL-STD-2525E section 5.3
 * (symbol composition): frame, fill, icon, sector modifiers, headquarters / task force / dummy,
 * echelon or mobility amplifier, operational condition, and the restricted-target and no-strike
 * marks, then the amplifiers around it (amplifiers.ts).
 *
 * Every part is drawn in one frame (612 x 792, octagon centered on (306, 396)), so composing a
 * symbol is stacking parts; the output is cropped to what was drawn and scaled to `size`.
 */
import {GENC_COUNTRIES, gencCountry, parseSidc, type NumericSidc, type Problem} from '@zaes/sidc';
import {getEntity} from '@zaes/sidc/catalog';
import {clearOfFrame, SECTOR_TEXT_EXEMPT, templateModifier} from './sectorText.js';
import {AMPLIFIER_SPECS, cutText, FONT_SIZE, GAP, LAYOUTS, MAP_AMPLIFIERS, MAX_LENGTH, ROW, rowText, textLength, textSvg, textWidth, validateAmplifier, type AmplifierValue, type Amplifiers, type TextField, type TextStyle} from './amplifiers.js';
import {CONDITION_BAR, fillColor, identityColor, PART_FRAME_FILLS, unfilledColor, type ColorMode, type IdentityColors} from './colors.js';
import {decoration, decorators, hostIcon, hostLayout, refreshExtensions, registeredEntity, type Box} from './extensions.js';
import {ALWAYS_DASHED, baseContext, D_FRAME_SET, D_FRAME_SHAPE, FAMILY_KEY, FAMILY_SUFFIX, frameFamily, frameShapeOf, HQ_FLAGS_FOR_SHAPE, hqSetFor, jokerFakerHouse} from './frame.js';
import {OCTAGON, SECTOR_1_BOTTOM, SECTOR_2_TOP, insideOctagon} from './geometry.js';
import {PART_SETS, registerPartSet as setPartSet} from './partSets.js';
import {PARTS_2525E} from './parts/parts2525e.js';
import {POINT_TEMPLATES_2525E} from './parts/pointTemplates2525e.js';
import type {Part} from './parts/types.js';
import {bracketAroundEchelon, dummyAboveBracket} from './taskForce.js';

export interface SymbolOptions {
    /** Height in pixels of the bounding octagon (about a land unit frame's height). Default 50. */
    readonly size?: number;
    /**
     * Which standard's drawings to use. Default: the code's own (a 2525D or APP-6D version draws with
     * 2525D's once `use2525D()` has loaded them, anything else with 2525E's).
     */
    readonly standard?: '2525D' | '2525E';
    /**
     * Which standard a 15-character letter code is read as: 2525C (the default, `use2525C()`), 2525B
     * Change 2 (`use2525B()`, in `@zaes/military-symbols/2525b`) or APP-6(B) (`useAPP6B()`, in
     * `@zaes/military-symbols/app6b`). They share their code structure.
     */
    readonly letterStandard?: LetterStandard;
    /** Draw the frame (Table XIV). Default true. */
    readonly frame?: boolean;
    /** Fill the frame with its identity's color (Table XIV). Default true. */
    readonly fill?: boolean;
    /** Fill opacity; 2525E 5.5 suggests 0.35 for a translucent fill. Default 1. */
    readonly fillOpacity?: number;
    /**
     * Draw the icon and sector modifiers (Table XIV). Default true. With the frame off and the fill on,
     * the icon is drawn unframed in its identity's color (Table XIV, Table V); with all three off,
     * only a dot marks the location.
     */
    readonly icon?: boolean;
    /** Draw the sector modifiers (Table XIV's entity-type level display turns them off). Default true. */
    readonly modifiers?: boolean;
    /**
     * Mine warfare icons (Appendix H): the colored MEDAL icon (default), in an unfilled frame drawn in its
     * identity's Table XVI color, or the black alternative icon in the normal filled frame (H.7.2).
     */
    readonly mineWarfare?: 'medal' | 'alternative';
    /**
     * The main icon's size, as a multiple of its standard size (the main sector, 0.4L). Default 1, the
     * standard. Above 1 enlarges it within the bounding octagon when one or no sector modifiers are shown
     * (5.3.1.2), centered in the octagon or in the octagon less the shown modifier's sector, its lines kept
     * at their width; `'fit'` makes it as large as that room allows (0.9 of it). A size the room cannot
     * take is reduced to the largest that fits, and below 1 draws the standard size, each with a problem.
     * Only main icons with one drawing for every frame are enlarged: a drawing per frame family is made to
     * sit against its frame. A registered icon's `style.iconScale` replaces this for its own code.
     */
    readonly iconScale?: number | 'fit';
    /** The same as `iconScale: 'fit'`, when `iconScale` is not given. Default false. */
    readonly enlargeIcons?: boolean;
    /** Table XV color range for filled symbols. Default `light`. */
    readonly colorMode?: ColorMode;
    /** An unfilled symbol drawn in its identity's Table XVI color. Default false. */
    readonly unfilled?: boolean;
    /**
     * Drawn for a dark background (5.5 b): the frame, icon, modifiers and amplifiers in white where they are
     * black on a light background, a black-and-white dotted frame's dots swapped, and a text halo black by
     * default. Default false. Monochrome and unfilled symbols keep their own colors.
     */
    readonly darkBackground?: boolean;
    /** Draw every line in this color, with no fill (monochrome). */
    readonly monochrome?: string;
    /** The frame's line color, or one per standard identity (`{friend: ..., hostile: ...}`). Default black. */
    readonly frameColor?: IdentityColors;
    /**
     * The frame's fill, in place of the identity's Table XV color (a house palette; pair it with
     * `fillOpacity`). The standard's colors carry the identity: a host that replaces them keeps the
     * frame shapes, which carry it too. One per standard identity keeps the identity in the color as well.
     */
    readonly fillColor?: IdentityColors;
    /**
     * Every line drawn (frame, icon, modifiers, marks, amplifier graphics) this many times its standard
     * weight; text is unchanged. Default 1.
     */
    readonly lineWeight?: number;
    /** The icon's line and fill color (what the parts draw black), or one per standard identity. Default black. */
    readonly iconColor?: IdentityColors;
    /** A halo of this width (in pixels) around everything drawn, for contrast on a map. Default 0. */
    readonly outlineWidth?: number;
    /** The halo's color. Default white. */
    readonly outlineColor?: string;
    /** Operational condition as Table X's slashes (default) or Table XI's colored bars. */
    readonly condition?: 'slash' | 'bar';
    /** Draw the bounding octagon and its sector lines, as the standard's plates do (for checking drawings). */
    readonly octagonGuide?: boolean;
    /**
     * How the words of sectors 1 and 2 are lettered. `'template'` (the default) draws every word modifier
     * at one size on one baseline per sector, centered, shrinking only a word too long for its sector;
     * `'plate'` letters each as the standard's plate does, at its own size and height. Sea subsurface,
     * missile and control measure point symbols are lettered as their plates in either case.
     */
    readonly sectorText?: 'template' | 'plate';
    /** Text and graphic amplifiers, by Table VI field letter, placed by the symbol's appendix figure. */
    readonly amplifiers?: Amplifiers;
    /** Draw AS (country) from SIDC positions 28–30 when `amplifiers.AS` is not given. Default true. */
    readonly countryFromCode?: boolean;
    /** Amplifier text color, or one per standard identity. Default black. */
    readonly textColor?: IdentityColors;
    /** A halo behind amplifier text, in pixels, for reading it on a map. Default 0. */
    readonly textHalo?: number;
    /** The text halo's color. Default white. */
    readonly textHaloColor?: string;
    /** Amplifier font family. Default `sans-serif`. */
    readonly font?: string;
    /**
     * Write amplifier text as given. By default it is written in upper case, as 5.3.7 says all text shall
     * be ("All text shall be presented in upper case sans serif font").
     */
    readonly keepTextCase?: boolean;
    /**
     * Amplifier text size as a multiple of the standard's, from 0.5 to 2 (outside that, the nearest). The
     * columns' rows spread or close about the octagon's middle with it. Default 1.
     */
    readonly textScale?: number;
    /**
     * A rounded box behind each block of amplifier text outside the frame, for reading it over a busy map:
     * `true` for the background's color (white, black with `darkBackground`) at 0.85 opacity, or its own
     * color, opacity (0-1) and border, each color one for all or one per standard identity
     * (`{friend: ..., hostile: ...}`), as `textColor` takes them. Default none.
     */
    readonly textBackdrop?: boolean | {readonly color?: IdentityColors; readonly opacity?: number; readonly borderColor?: IdentityColors};
    /**
     * Make the picture a square with the anchor at its middle (larger, with empty room), for hosts that
     * center an image on its location and cannot offset it. Default false: the picture is just large
     * enough, and `anchor` says where the location is in it.
     */
    readonly centerOnAnchor?: boolean;
    /**
     * The engagement bar's fill. Default the symbol's own fill (5.3.7.15.1); for target designation
     * (5.3.7.15.2) red (255, 0, 0) for a target, white for a non-target.
     */
    readonly engagementColor?: string;
    /**
     * The headquarters staff's length below the frame, as a multiple of the standard's one octagon height
     * (5.3.7.1 "shall extend a distance of one octagon height"), from 0.25 to 3. Default 1. Any other value
     * is off-standard and `problems` says so. The staff's foot is the symbol's location, so a shorter
     * staff draws the frame closer to it.
     */
    readonly hqStaffLength?: number;
    /**
     * The thinnest a control measure point's heaviest line may be drawn, in pixels. Points are drawn at
     * their plates' line weight, which at map sizes is under a pixel; below this their lines are
     * thickened together, keeping their proportions. Default 1.5; 0 draws the plates' weight at any size.
     */
    readonly minLineWidth?: number;
}

export interface RenderedSymbol {
    /** A complete `<svg>` element. */
    readonly svg: string;
    readonly width: number;
    readonly height: number;
    /** The point placed on the map, in pixels from the top left: the octagon's center, or the foot of a headquarters staff. */
    readonly anchor: {readonly x: number; readonly y: number};
    /** The bounding octagon's box, in pixels; text amplifiers are placed around it. */
    readonly octagon: {readonly x: number; readonly y: number; readonly width: number; readonly height: number};
    /** Everything that could not be drawn as the code asks, or a code the standard does not define. */
    readonly problems: readonly string[];
    /**
     * The amplifiers this symbol has a place for, by Table VI field letter: the text fields of its
     * placement figure or Appendix L template, then the graphic ones (Q, AJ). A field given that is not
     * here is not drawn, and `problems` says so. AH, AI and AK are drawn on the map, not here.
     */
    readonly fields: readonly string[];
    /**
     * The host's registrations this symbol drew with (`registerIcons`, `registerLayout`,
     * `registerDecorator`), so a house drawing is never taken for the standard's. Empty for the standard alone.
     */
    readonly extensions: readonly string[];
    /**
     * True when the code could not be read or translated into a symbol (a malformed code, a symbol set or
     * entity the standard does not define, a letter code with no translation): what is drawn is the invalid
     * symbol of MIL-STD-2525E 5.3.5 (an inverted question mark in a yellow clover frame), and `problems`
     * says why.
     */
    readonly invalid?: boolean;
}

/** Room left around what is drawn, in part units, for strokes reaching past their boxes. */
const PAD = 6;

interface Layer {
    readonly svg: string;
    readonly box: readonly [number, number, number, number];
    /** Amplifier text outside the frame: the block it belongs to, which `textBackdrop` puts one box behind. */
    readonly backdrop?: string;
    /** The standard identity a backdrop's colors are chosen for (position 4). */
    readonly identity?: string;
}

/**
 * Adds a standard's drawings (the `/2525d` entry calls this). Symbols already drawn, on maps too, are
 * drawn again with them.
 */
export function registerPartSet(standard: '2525D', parts: Parameters<typeof setPartSet>[1]): void {
    if (PART_SETS[standard] === parts) return;
    setPartSet(standard, parts);
    refreshExtensions();
}

/**
 * A letter code's own drawing (2525C's frame, fill and icon), in place of the 2525D code's: the frame's
 * fill and outline parts (none for an unframed symbol), an installation bar, and the icon parts with
 * the color each is drawn in (black, the icon color, when none is given).
 */
export interface LetterDrawing {
    /**
     * `outlineOnly`: the outline in the identity's fill color, with no fill (2525C's sea mines). `dashes`: the
     * black and white outline of an uncertain identity (pending, assumed friend, suspect): the outline drawn
     * white, these dashes over it in the line color. `mark`: text written where the exercise letter goes, after
     * it (2525B's "?" in field E for an assumed friend or suspect).
     */
    readonly frame?: {readonly fill: Part; readonly line: Part; readonly bar?: Part; readonly outlineOnly?: boolean; readonly dashes?: Part; readonly mark?: string};
    /** `color: 'fill'` is the identity's fill color (the line color when unfilled). */
    readonly icons: readonly {readonly part: Part; readonly color?: string}[];
}

/**
 * Turns a 2525C letter code into the 2525D code it draws as, with what the conversion could not keep,
 * and the code's own drawing when there is one.
 */
export type LetterConverter = (code: string, letterStandard: LetterStandard) => {sidc?: string; problems: readonly string[]; drawing?: LetterDrawing};

/** The letter-code standards: what position 1-15 codes are read as. */
export type LetterStandard = '2525C' | '2525B' | 'APP-6B';
let letterConverter: LetterConverter | undefined;

/** Lets `renderSymbol` take 2525C letter codes (the `/2525c` entry calls this). */
export function registerLetterConverter(converter: LetterConverter | undefined): void {
    if (letterConverter === converter) return;
    letterConverter = converter;
    // Symbols already drawn, on maps too, are drawn again with it.
    refreshExtensions();
}

/** The amplifier text's size as a multiple of the standard's (`textScale`), kept within 0.5-2. */
const textScaleOf = (options: SymbolOptions): number => {
    const k = options.textScale;
    return typeof k === 'number' && Number.isFinite(k) ? Math.min(2, Math.max(0.5, k)) : 1;
};

/** The color of a symbol's lines and text where the standard draws them black (5.5 b): white on a dark background. */
const ink = (options: SymbolOptions): string => (options.darkBackground && !options.monochrome && !options.unfilled ? '#FFFFFF' : '#000000');
/** A text halo's default: the background's color, against the ink. */
const halo = (options: SymbolOptions): string => (ink(options) === '#FFFFFF' ? '#000000' : '#ffffff');

/** A string written into an SVG attribute: quotes made single (a CSS font list stays valid), markup dropped. */
export const attrSafe = (v: string): string =>
    v
        // eslint-disable-next-line no-control-regex -- the control characters are what is removed
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
        .replace(/"/g, "'")
        .replace(/[<>]/g, '')
        .replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g, '&amp;');

/** The largest size drawn, in pixels. */
const MAX_SIZE = 10000;

/** Every string in an options object made safe to write into the SVG, at any depth. */
function safeStrings(v: unknown): unknown {
    if (typeof v === 'string') return attrSafe(v);
    if (!v || typeof v !== 'object' || Array.isArray(v)) return v;
    return Object.fromEntries(Object.entries(v).map(([k, vv]) => [k, safeStrings(vv)]));
}

/**
 * The options as drawn: every string made safe to write into the SVG, and a size, line weight or speed
 * leader that is not a finite positive number replaced by the default, with a problem saying so (a size
 * of 0 or NaN once wrote `width="NaN"`).
 */
function checkedOptions(given: SymbolOptions, problems: string[]): SymbolOptions {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(given)) {
        if (typeof v === 'string') out[k] = attrSafe(v);
        else if (v && typeof v === 'object' && !Array.isArray(v) && k !== 'amplifiers')
            // Colors per identity ({friend: '#...', ...}), and the backdrop's colors, which may be per identity too.
            out[k] = safeStrings(v);
        else out[k] = v;
    }
    const positive = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v > 0;
    if (given.size !== undefined && !positive(given.size)) {
        problems.push(`size ${String(given.size)} is not a positive number: drawn at the default size, 50`);
        delete out.size;
    }
    if (given.lineWeight !== undefined && !positive(given.lineWeight)) {
        problems.push(`lineWeight ${String(given.lineWeight)} is not a positive number: drawn at 1`);
        delete out.lineWeight;
    }
    // A size past this many pixels draws nothing a screen can show, and its numbers overflow the SVG's.
    if (positive(given.size) && given.size! > MAX_SIZE) {
        problems.push(`size ${given.size} is more than ${MAX_SIZE} pixels: drawn at ${MAX_SIZE}`);
        out.size = MAX_SIZE;
    }
    const nonNegative = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
    for (const [key, fallback] of [['outlineWidth', 'no outline'], ['minLineWidth', 'the default, 1.5'], ['textHalo', 'no halo']] as const) {
        if (given[key] !== undefined && !nonNegative(given[key])) {
            problems.push(`${key} ${String(given[key])} is not a finite number of 0 or more: drawn with ${fallback}`);
            delete out[key];
        }
    }
    if (given.fillOpacity !== undefined) {
        const o = given.fillOpacity;
        if (typeof o !== 'number' || !Number.isFinite(o)) {
            problems.push(`fillOpacity ${String(o)} is not a number from 0 to 1: drawn opaque`);
            delete out.fillOpacity;
        } else if (o < 0 || o > 1) {
            problems.push(`fillOpacity ${o} is not from 0 to 1: drawn at ${o < 0 ? 0 : 1}`);
            out.fillOpacity = o < 0 ? 0 : 1;
        }
    }
    if (given.colorMode !== undefined && !['light', 'medium', 'dark'].includes(given.colorMode)) {
        problems.push(`colorMode ${JSON.stringify(given.colorMode)} is light, medium or dark: drawn light`);
        delete out.colorMode;
    }
    const aj = given.amplifiers?.AJ;
    if (aj && (!Number.isFinite(aj.direction) || !positive(aj.length))) {
        problems.push('AJ (speed leader) needs a finite direction and a positive length: not drawn');
        const {AJ: _, ...rest} = given.amplifiers!;
        out.amplifiers = rest;
    }
    return out as SymbolOptions;
}

/**
 * Draws a SIDC: a 2525E code with 2525E's drawings, a 2525D code with 2525D's once `use2525D()` has
 * loaded them, a 2525C letter code once `use2525C()` has (converted to 2525D).
 */
export function renderSymbol(sidc: string, given: SymbolOptions = {}): RenderedSymbol {
    const parsed = parseSidc(sidc);
    const problems: string[] = parsed.problems.map((p: Problem) => `position ${p.position}: ${p.message}`);
    // `null` options (JSON, a host passing "none") are the defaults, as `undefined` is.
    const options = checkedOptions(given ?? {}, problems);
    if (!parsed.ok) return invalidSymbol(problems, options);
    if (parsed.sidc.kind !== 'numeric') {
        if (!letterConverter) return invalidSymbol([...problems, "a 2525C letter code: call use2525C(), in @zaes/military-symbols/2525c, to draw these"], options);
        const converted = letterConverter(parsed.sidc.code, options.letterStandard ?? '2525C');
        if (!converted.sidc) return invalidSymbol([...problems, ...converted.problems], options);
        const again = parseSidc(converted.sidc);
        if (!again.ok || again.sidc.kind !== 'numeric') return invalidSymbol([...problems, ...converted.problems, `the converted code ${converted.sidc} does not read`], options);
        return compose(again.sidc, options, [...problems, ...converted.problems], converted.drawing, true);
    }
    // A symbol set the code's standard does not define cannot be translated into a symbol (5.3.5).
    if (parsed.problems.some((p) => p.position === 5)) return invalidSymbol(problems, options);
    return compose(parsed.sidc, options, problems);
}

/** Which drawings a code is drawn with: its own standard's when loaded, else 2525E's (with a problem). */
function drawingSet(sidc: NumericSidc, options: SymbolOptions, problems: string[]): {standard: '2525E' | '2525D'; parts: Readonly<Record<string, Part>>} {
    const wanted = options.standard ?? (sidc.standard === '2525D' || sidc.standard === 'APP-6D' ? '2525D' : '2525E');
    const parts = PART_SETS[wanted];
    if (parts) return {standard: wanted, parts};
    problems.push("2525D's drawings are not loaded (call use2525D(), in @zaes/military-symbols/2525d): drawn with 2525E's");
    return {standard: '2525E', parts: PARTS_2525E};
}

function compose(sidc: NumericSidc, given: SymbolOptions, problems: string[], own?: LetterDrawing, letterCode = false): RenderedSymbol {
    const {standard, parts} = drawingSet(sidc, given, problems);
    // A registered icon's house style takes the place of the display options' colors and weight for this
    // symbol alone. Monochrome and unfilled display keep their single colors. A letter code takes it, and
    // the registered drawing in place of its own, only when the registration asks (`letterCodes`).
    const registered = hostIcon(standard, sidc.symbolSet + sidc.entityCode);
    const reaches = registered && (!own || registered.letterCodes);
    const house = reaches ? registered.style : undefined;
    const ownIcons = own && !(reaches && registered.part) ? own.icons : undefined;
    const options: SymbolOptions = house
        ? {
              ...given,
              ...(given.monochrome || given.unfilled ? {} : house),
              ...(house.lineWeight !== undefined ? {lineWeight: house.lineWeight} : {}),
              ...(house.iconScale !== undefined ? {iconScale: house.iconScale} : {}),
          }
        : given;
    const legacy = standard === '2525D';
    // 2525D keys its frames by symbol set; 2525E by frame shape, which also decides the amplifier layout.
    const shape = legacy ? D_FRAME_SHAPE[sidc.symbolSet] : frameShapeOf(sidc);
    const {context, mark} = baseContext(sidc.context);
    // The marks set against the frame follow the frame drawn (Table II's Joker and Faker take friend shapes,
    // but 2525E's space and air frames for them are the hostile house).
    const houseFrame = jokerFakerHouse(sidc, context, shape, legacy);
    const family = frameFamily(context, sidc.standardIdentity, shape, legacy, houseFrame);
    const layers: Layer[] = [];
    const part = (key: string): Part | undefined => parts[key];
    const extensions: string[] = [];
    // A host's drawing for an icon or modifier key, noted where it is used.
    const host = (key: string): Part | undefined => {
        const r = hostIcon(standard, key);
        if (r && !extensions.includes(r.label)) extensions.push(r.label);
        return r?.part;
    };
    const id = sidc.standardIdentity;
    if (reaches && (house || (own && registered.part))) extensions.push(registered.label);

    const mono = options.monochrome;
    // Suspect's orange is 2525E's (Tables XV, XVI); 2525D, APP-6(D), APP-6(E) and 2525C letter codes draw it red.
    const orange = !letterCode && (sidc.standard === '2525E' || sidc.standard === undefined);
    const lineColor = mono ?? (options.unfilled ? unfilledColor(sidc.standardIdentity, orange) : undefined);
    // H.7.2: a MEDAL mine warfare icon is framed by the unfilled frame; its icon keeps its threat colors.
    const medal = sidc.symbolSet === '36' && !own && options.icon !== false && options.mineWarfare !== 'alternative' && !!part(sidc.symbolSet + sidc.entityCode);
    const frameLine = identityColor(options.frameColor, id) ?? lineColor ?? (medal ? unfilledColor(sidc.standardIdentity, orange) : ink(options));
    // A dotted frame's white, under its dots: black on a dark background, so the dots still alternate.
    const under = ink(options) === '#FFFFFF' ? '#000000' : '#FFFFFF';
    const filled = options.fill !== false && !mono && !options.unfilled && !medal;
    const fill = filled ? (identityColor(options.fillColor, id) ?? fillColor(sidc.standardIdentity, options.colorMode ?? 'light', orange)) : 'none';
    const fillOpacity = options.fillOpacity ?? 1;
    // Table XIV: frame off, fill on, icon on is an unframed icon in its identity's color (Table V);
    // a civilian icon's white fill takes that color too.
    const unframedIcon = options.frame === false && filled && options.icon !== false;
    const iconColorGiven = identityColor(options.iconColor, id);
    const iconLine = iconColorGiven ?? lineColor ?? (unframedIcon ? fillColor(sidc.standardIdentity, options.colorMode === 'light' || !options.colorMode ? 'medium' : options.colorMode, orange) : ink(options));
    const iconWhite = unframedIcon ? iconLine : undefined;

    // Frame (Tables I-IV). Own ship (30 150000) draws no frame, only its octagon-sized icon.
    let frameBox: readonly [number, number, number, number] | undefined;
    // The frame's outline as drawn, which the task force bracket's legs meet.
    let frameSvg: string | undefined;
    let iconBox: readonly [number, number, number, number] | undefined;
    // The icon as drawn (colored for the display options), for a field written in its own text style.
    let iconSvg: string | undefined;
    const ownShip = sidc.symbolSet === '30' && sidc.entityCode === '150000' && (shape === 'A' || sidc.frameShape === '0');
    if (own) {
        // A letter code's own frame: a fill shape and an outline shape (2525C draws its frames so).
        const f = own.frame;
        if (f) {
            frameBox = [f.line[0], f.line[1], f.line[2], f.line[3]];
            frameSvg = f.line[4];
            const fillSvg = (p: Part) => p[4].replace(/<path /g, `<path fill="${fill}"${fillOpacity < 1 ? ` fill-opacity="${fillOpacity}"` : ''} `);
            if (options.frame !== false && f.outlineOnly) layers.push(iconLayer(f.line, fill !== 'none' ? fill : frameLine));
            else if (options.frame !== false) {
                if (fill !== 'none') layers.push({svg: fillSvg(f.fill), box: [f.fill[0], f.fill[1], f.fill[2], f.fill[3]]});
                layers.push(iconLayer(f.line, f.dashes ? under : frameLine));
                if (f.dashes) layers.push(iconLayer(f.dashes, frameLine));
                if (f.bar) layers.push(iconLayer(f.bar, frameLine));
            } else if (filled && options.icon === false) layers.push(locationDot(fill));
            const letter = (contextLetter(context, sidc.standardIdentity) ?? '') + (f.mark ?? '');
            if (letter && options.frame !== false) layers.push(contextLetterLayer(letter, frameBox, frameLine));
        }
    } else if (shape && !ownShip) {
        const planned = sidc.status === '1' && !ALWAYS_DASHED.has(sidc.standardIdentity);
        const frameKey = legacy ? D_FRAME_SET[sidc.symbolSet] ?? '00' : shape;
        // 2525E's Joker and Faker space and air frames are the suspect and hostile houses (Table II), lettered.
        const frameContext = houseFrame ? '0' : context;
        const key = `${frameContext}_${sidc.standardIdentity}${frameKey}_${planned ? '1' : '0'}`;
        let frame = part(key) ?? part(`${frameContext}_${sidc.standardIdentity}${frameKey}_0`);
        // An exercise or simulation frame the drawings lack: the reality frame, which it repeats, with its letter.
        if (!frame && context !== '0') {
            frame = part(`0_${sidc.standardIdentity}${frameKey}_${planned ? '1' : '0'}`) ?? part(`0_${sidc.standardIdentity}${frameKey}_0`);
            if (frame) problems.push(`no ${context === '1' ? 'exercise' : 'simulation'} frame for identity ${sidc.standardIdentity}, shape ${shape}: drawn with the reality frame`);
        }
        if (!frame) problems.push(`no frame for context ${context}, identity ${sidc.standardIdentity}, shape ${shape}`);
        else {
            frameBox = [frame[0], frame[1], frame[2], frame[3]];
            frameSvg = frame[4];
            if (options.frame !== false) layers.push({svg: under === '#FFFFFF' ? recolorFrame(frame[4], fill, fillOpacity, frameLine) : darkFrame(frame[4], fill, fillOpacity, frameLine), box: frameBox});
            else if (filled && options.icon === false) layers.push(locationDot(fill));
            const letter = contextLetter(context, sidc.standardIdentity);
            if (letter && options.frame !== false) layers.push(contextLetterLayer(letter, frameBox, frameLine));
        }
    }

    // Icon and sector modifiers (5.3.4, 5.3.6). Full-frame icons have a drawing per frame family. A letter
    // code's own glyphs, unless a registration reaching letter codes draws it instead.
    if (ownIcons) {
        if (options.icon !== false)
            for (const {part: p, color} of ownIcons) {
                // A glyph's own color stays unless every line is one color (monochrome, unfilled) or
                // the icon color is set; white turns the identity's color when the icon is unframed.
                const white = color && /^#fff(fff)?$/i.test(color);
                const c = color === 'fill' ? (fill !== 'none' ? fill : (lineColor ?? iconLine)) : (iconColorGiven ?? lineColor ?? (color ? (white && iconWhite ? iconWhite : color) : iconLine));
                layers.push(iconLayer(p, c));
                iconBox ??= [p[0], p[1], p[2], p[3]];
            }
    } else if (options.icon !== false) {
        // The plain drawing, the frame family's full-frame variant, or a mine-warfare icon's alternative
        // form (Appendix H's second icon column, `_a`): asked for, or the only form (110600, 110700).
        const alternative = options.mineWarfare === 'alternative' && sidc.symbolSet === '36';
        const sectorTemplate = options.sectorText !== 'plate' && !SECTOR_TEXT_EXEMPT.has(sidc.symbolSet);
        const variant = (key: string) => (hostIcon(standard, key)?.part ? host(key) : undefined) ?? (alternative ? part(`${key}_a`) : undefined) ?? part(key) ?? part(`${key}_${FAMILY_SUFFIX[family]}`) ?? part(`${key}_a`);
        // The unknown dimension (set 00) draws its "?" in every frame (Table I, 5.3.8): the icon of entity
        // 000000 there, where every other set's 000000 is its frame alone.
        const unknownDimension = sidc.symbolSet === '00' && sidc.entityCode === '000000' ? part('00000000') : undefined;
        if (unknownDimension) {
            layers.push(iconLayer(unknownDimension, iconLine, iconWhite));
            iconBox = [unknownDimension[0], unknownDimension[1], unknownDimension[2], unknownDimension[3]];
            iconSvg = layers[layers.length - 1].svg;
        } else if (sidc.entityCode !== '000000') {
            const entity = getEntity(sidc.symbolSet, sidc.entityCode, sidc.standard);
            const hosted = hostIcon(standard, sidc.symbolSet + sidc.entityCode);
            // An entity APP-6(E) adds is drawn for an APP-6(E) code with APP-6(E)'s drawing (keyed `A` where the
            // 2525E building blocks draw the code otherwise), and for a 2525D or APP-6(D) code where 2525D defines
            // it too (the catalog finds it for that standard). Any other code naming one names nothing its
            // standard defines: invalid, whichever drawings are loaded.
            const app6eOnly = !entity && !hosted?.part && !!getEntity(sidc.symbolSet, sidc.entityCode, 'APP-6E');
            const app6eOwn = sidc.standard === 'APP-6E' && entity?.standard === 'APP-6E' && !hosted?.part ? variant('A' + sidc.symbolSet + sidc.entityCode) : undefined;
            let icon = app6eOnly ? undefined : (app6eOwn ?? variant(sidc.symbolSet + sidc.entityCode));
            // A host's icon for a code the standard does not define: drawn, and said so (the code reads
            // as nothing anywhere else).
            if (hosted && !entity) problems.push(`entity ${sidc.entityCode} is not in symbol set ${sidc.symbolSet} of the standard: drawn with the registered ${registeredEntity(sidc.symbolSet, sidc.entityCode)?.name ?? 'icon'}`);
            const iconType = hosted?.part ? hosted.iconType : entity?.iconType;
            const scale = options.iconScale ?? (options.enlargeIcons ? 'fit' : 1);
            if (icon?.[4] && scale !== 1) {
                // Only an icon with one drawing for every frame: a drawing per frame family is made to sit
                // against its frame, and moving it would break that.
                const single = iconType === 'Main' && (hosted?.part ? icon === hosted.part : icon === part(sidc.symbolSet + sidc.entityCode));
                if (scale !== 'fit' && !(typeof scale === 'number' && scale >= 1 && Number.isFinite(scale))) problems.push(`iconScale ${String(scale)} is not 1 or more, or 'fit': drawn at the standard size`);
                else if (!single) {
                    if (scale !== 'fit') problems.push(`iconScale ${scale}: ${entity?.name ?? 'this icon'} is drawn to its frame and keeps its standard size`);
                } else {
                    const shown = options.modifiers === false ? [] : [sidc.sector1 !== '00' || sidc.sector1Identifier !== '0' ? 1 : 0, sidc.sector2 !== '00' || sidc.sector2Identifier !== '0' ? 2 : 0].filter(Boolean);
                    const enlarged = enlargeIcon(icon, shown, scale);
                    icon = enlarged.icon;
                    if (enlarged.problem) problems.push(enlarged.problem);
                }
            }
            if (icon && sidc.symbolSet === '25') icon = legibleLines(icon, (options.minLineWidth ?? 1.5) / ((options.size ?? 50) / OCTAGON.height));
            // An entity drawn as nothing (10 110000, Command and Control: its icon is the AA field) adds no
            // layer: its empty box, at the origin, would stretch the symbol's bounds and place amplifiers there.
            if (icon) {
                if (icon[4]) {
                    layers.push(iconLayer(icon, iconLine, iconWhite));
                    iconBox = [icon[0], icon[1], icon[2], icon[3]];
                    iconSvg = layers[layers.length - 1].svg;
                }
            }
            else if (!entity) {
                // An entity the standard does not define cannot be translated into a symbol (5.3.5).
                problems.push(`entity ${sidc.entityCode} is not in symbol set ${sidc.symbolSet}`);
                return invalidSymbol(problems, given);
            }
            else if (entity.kind === 'hierarchy') problems.push(`${entity.name} (${sidc.entityCode}) is reserved for the hierarchy and has no icon`);
            else problems.push(`no drawing for ${entity.name} (${sidc.symbolSet} ${sidc.entityCode})`);
        }
        const modifier = (sector: 1 | 2, code: string, identifier: string) => {
            // 00 is Unspecified in a set's own table; in the common tables (identifier 1 or 2) it is a modifier.
            if (code === '00' && identifier === '0') return;
            const key = identifier === '0' ? `${sidc.symbolSet}${code}${sector}` : `${identifier}${code}_${sector}`;
            const drawn = variant(key);
            const lettered = drawn && sectorTemplate && !hostIcon(standard, key)?.part ? templateModifier(drawn, sector) : drawn;
            // A drawing (not a word) kept clear of the frame's inside edge.
            const m = lettered && sectorTemplate && frameSvg && !/<text\b/.test(lettered[4]) ? clearOfFrame(lettered, sector, frameSvg) : lettered;
            if (m) layers.push(iconLayer(m, iconLine, iconWhite));
            else problems.push(`no drawing for sector ${sector} modifier ${identifier === '0' ? '' : identifier}${code} of symbol set ${sidc.symbolSet}`);
        };
        if (options.modifiers !== false) {
            modifier(1, sidc.sector1, sidc.sector1Identifier);
            modifier(2, sidc.sector2, sidc.sector2Identifier);
        }
    }

    // Table XIV's last row: frame, fill and icon all off marks only the location.
    if (options.frame === false && !filled && options.icon === false) layers.push(locationDot(frameLine));

    // Mine warfare symbols take no amplifiers (5.3.7, H.7.1): neither the graphic ones of positions 8-10
    // nor any text.
    const mineWarfare = sidc.symbolSet === '36';
    if (mineWarfare && (sidc.hqTfDummy !== '0' || sidc.amplifyingDescriptor !== '00'))
        problems.push('mine warfare symbols take no amplifiers (H.7.1): headquarters/task force/dummy and amplifying descriptor not drawn');

    // Headquarters, task force, feint/dummy (Table A-VII, 5.3.7.1–5.3.7.4).
    let anchor = {x: OCTAGON.cx, y: OCTAGON.cy};
    if (sidc.hqTfDummy !== '0' && shape && !mineWarfare) {
        const set = legacy ? D_FRAME_SET[sidc.symbolSet] : hqSetFor(shape, family);
        const asked = Number(sidc.hqTfDummy);
        // Only the marks Table VI gives the frame (the dismounted individual takes the dummy alone...).
        const allowed = legacy ? 7 : (HQ_FLAGS_FOR_SHAPE[shape] ?? 7);
        const flags = asked & allowed;
        const refused = [[1, 'feint/dummy'], [2, 'headquarters'], [4, 'task force']].filter(([bit]) => asked & ~allowed & (bit as number)).map(([, name]) => name);
        if (refused.length) problems.push(`Table VI gives frame shape ${shape} no ${refused.join(' or ')} amplifier: not drawn`);
        let marks = set ? hqParts(parts, FAMILY_KEY[family], set, flags) : undefined;
        // A task force holds the echelon (field B within field D): its bracket is grown around it.
        const echelon = /^(1[1-8]|2[1-6])$/.test(sidc.amplifyingDescriptor) ? part(FAMILY_KEY[family] + sidc.amplifyingDescriptor) : undefined;
        const bracket = set && echelon && flags & 4 ? parts[`${FAMILY_KEY[family]}${set}4`] : undefined;
        const grown = bracket && echelon && bracketAroundEchelon(bracket, echelon, frameSvg);
        const pieces = set && grown ? hqParts(parts, FAMILY_KEY[family], set, flags, true) : undefined;
        const dummy = set && flags & 1 ? parts[`${FAMILY_KEY[family]}${set}1`] : undefined;
        if (grown && pieces) marks = pieces.map((p) => (p === bracket ? grown : p === dummy ? dummyAboveBracket(p, grown) : p));
        const k = staffScale(options.hqStaffLength, problems);
        if (!marks) problems.push(`no headquarters/task force/dummy marks for frame shape ${shape}`);
        else
            for (const raw of marks) {
                const m = k === 1 ? raw : scaleStaff(raw, k);
                layers.push(iconLayer(m, frameLine));
                const staff = staffFoot(m[4]);
                if (staff) anchor = staff;
            }
    }

    // Echelon, mobility, towed array, leadership (Table A-VIII).
    // The leadership amplifier (71) is for dismounted individuals only (5.3.9, Figure 28).
    if (sidc.amplifyingDescriptor === '71' && shape !== '6')
        problems.push('the leadership amplifier (71) is used with dismounted individual symbols only (5.3.9): not drawn');
    else if (sidc.amplifyingDescriptor !== '00' && !mineWarfare) {
        const misplaced = descriptorProblem(sidc.symbolSet, sidc.amplifyingDescriptor);
        if (misplaced) problems.push(misplaced);
        const amp = part(FAMILY_KEY[family] + sidc.amplifyingDescriptor);
        if (amp) layers.push(iconLayer(amp, frameLine));
        else problems.push(`no drawing for amplifying descriptor ${sidc.amplifyingDescriptor}`);
    }

    // Operational condition (Tables X and XI), in the status position (A.5.3.4.1).
    if (frameBox && ['2', '3', '4', '5'].includes(sidc.status)) {
        if (options.condition === 'bar') layers.push(conditionBar(frameBox, CONDITION_BAR[sidc.status], frameLine));
        else if (sidc.status === '3' || sidc.status === '4') {
            const slash = part(sidc.status);
            if (slash) layers.push(iconLayer(slash, frameLine));
        }
    }

    if (options.octagonGuide) {
        const g = part('octagon');
        if (g) layers.unshift({svg: g[4], box: [g[0], g[1], g[2], g[3]]});
    }

    // Restricted target / no-strike (A.5.3.2, contexts 3–8).
    if (mark) {
        const m = part(mark);
        if (m) layers.push({svg: m[4], box: [m[0], m[1], m[2], m[3]]});
    }

    const fields: string[] = [];
    if (sidc.symbolSet === '25') amplifyPoint(sidc, iconBox, iconSvg, layers, options, problems, fields);
    else if (mineWarfare) unplacedFields(options.amplifiers ?? {}, fields, 'a mine warfare symbol (H.7.1)', problems);
    else amplify(sidc, shape, frameBox, anchor, layers, options, {fill, frameLine}, problems, fields, extensions);

    decorate(sidc, options, layers, {frame: frameBox, icon: iconBox, anchor, colors: {fill, frame: frameLine, icon: iconLine}}, problems, extensions);

    const rendered = toSvg(layers, anchor, options, problems, fields, extensions);
    SYMBOL_SETS.set(rendered, sidc.symbolSet);
    return rendered;
}

/** The symbol set each rendered symbol was drawn as, for `amplifierFields` (a letter code's converted set). */
const SYMBOL_SETS = new WeakMap<RenderedSymbol, string>();

/** Table VI's symbol sets for the amplifiers drawn on the map: AH and AI (AK names none: every framed one). */
const MAP_FIELD_SETS: Readonly<Record<string, readonly string[] | undefined>> = {
    AH: ['01', '05', '10', '15', '20', '25', '27', '30', '35', '40'],
    AI: ['01', '05', '10', '15', '20', '25', '27', '30', '35', '40'],
};

/**
 * Table XIV's location dot (rows 7 and 8): the fill's color with the fill on, the frame's with all off.
 * 5.3.11: a symbol shown as a dot is at least 0.15L across (L, the octagon's height).
 */
function locationDot(color: string): Layer {
    const r = Math.ceil(OCTAGON.height * 0.15 * 5) / 10;
    return {svg: `<circle cx="${OCTAGON.cx}" cy="${OCTAGON.cy}" r="${r}" fill="${color}"/>`, box: [OCTAGON.cx - r, OCTAGON.cy - r, 2 * r, 2 * r]};
}

/**
 * Where Table VI and 5.3.7 give an amplifying descriptor no place, said so (the mark is still drawn): an
 * echelon (field B) on units, civilian organizations, control measures and cyberspace, and the air and
 * space figures (C-2, D-3); mobility (field R, 5.3.7.10: "only used for equipment"; Table VI lists set 10)
 * on equipment; a towed array (5.3.7.13.5) on sea surface and subsurface.
 */
function descriptorProblem(symbolSet: string, descriptor: string): string | undefined {
    if (symbolSet === '00') return undefined;
    const kind = /^(1[1-8]|2[1-6])$/.test(descriptor) ? 'echelon' : /^(3[1-7]|4[12]|5[12])$/.test(descriptor) ? 'mobility' : /^6[12]$/.test(descriptor) ? 'towed array' : undefined;
    const sets: Readonly<Record<string, readonly string[]>> = {echelon: ['01', '05', '10', '11', '25', '60'], mobility: ['10', '15'], 'towed array': ['30', '35']};
    if (!kind || sets[kind].includes(symbolSet)) return undefined;
    return `Table VI gives symbol set ${symbolSet} no ${kind} amplifier (${descriptor}): drawn as given`;
}

/**
 * Text and graphic amplifiers (5.3.7, Table VI, the appendices' placement figures): the columns to
 * either side of the frame, C over air and space frames, AA inside the frame, the engagement bar on
 * top, and the direction of movement and speed leader.
 */
function amplify(
    sidc: NumericSidc,
    shape: string | undefined,
    frameBox: readonly [number, number, number, number] | undefined,
    anchor: {x: number; y: number},
    layers: Layer[],
    options: SymbolOptions,
    paint: {fill: string; frameLine: string},
    problems: string[],
    fields: string[],
    extensions: string[],
): void {
    const given = options.amplifiers ?? {};
    const values = textValues(given, options, problems);
    if (values.AS === undefined && options.countryFromCode !== false && sidc.country !== '000') {
        const country = gencCountry(sidc.country);
        if (country) values.AS = country.trigraph;
        else problems.push(`country ${sidc.country} (positions 28–30) is not a GENC code`);
    }
    const scale = (options.size ?? 50) / OCTAGON.height;
    const style: TextStyle = {
        color: identityColor(options.textColor, sidc.standardIdentity) ?? ink(options),
        font: options.font ?? 'sans-serif',
        halo: (options.textHalo ?? 0) / scale,
        haloColor: options.textHaloColor ?? halo(options),
    };
    const standardLayout = LAYOUTS[shape ?? '0'] ?? LAYOUTS['0'];
    const custom = hostLayout(sidc, shape ?? '0', standardLayout);
    // A host layout is named once it places something: the standard's figure would have looked the same otherwise.
    let wrote = false;
    const layout = custom?.layout ?? standardLayout;
    // The fields this frame has a place for: its figure's columns, C over air and space, and those of AA in
    // the frame, the engagement bar, the direction of movement and the speed leader its figure has.
    const graphics = layout.graphics ?? ['AA', 'AO', 'Q', 'AJ'];
    fields.push(...layout.left.flat(), ...layout.right.flat(), ...(layout.top ?? []), ...graphics);
    if (given.Q !== undefined && typeof given.Q !== 'number') problems.push(`field Q (direction of movement) is a number of degrees, not ${JSON.stringify(given.Q)}: not drawn`);
    unplacedFields(given, fields, custom ? `the registered layout "${custom.name}"` : `this symbol's placement figure (${FIGURES[shape ?? '0'] ?? FIGURES['0']})`, problems);
    invalidValues(given, fields, problems, false, !options.keepTextCase);
    const [fx, fy, fw, fh] = frameBox ?? [OCTAGON.x, OCTAGON.y, OCTAGON.width, OCTAGON.height];
    const leftEdge = Math.min(fx, OCTAGON.x) - GAP;
    const rightEdge = Math.max(fx + fw, OCTAGON.x + OCTAGON.width) + GAP;
    // Larger or smaller text spreads or closes its rows about the octagon's middle row.
    const ts = textScaleOf(options);
    const size = FONT_SIZE * ts;
    const baseline = (row: number) => OCTAGON.y + 2.5 * ROW + (row - 2) * ROW * ts + size * 0.35;

    const column = (rows: readonly (readonly TextField[])[], side: 'left' | 'right') =>
        rows.forEach((row, i) => {
            const text = rowText(row, values, problems);
            if (!text) return;
            wrote = true;
            const w = textWidth(text, size);
            const x = side === 'left' ? leftEdge : rightEdge;
            layers.push({
                svg: textSvg(x, baseline(i), text, side === 'left' ? 'end' : 'start', style, size),
                box: [side === 'left' ? x - w : x, baseline(i) - size, w, size * 1.25],
                backdrop: side,
                identity: sidc.standardIdentity,
            });
        });
    column(layout.left, 'left');
    column(layout.right, 'right');
    if (custom && wrote) extensions.push(`layout:${custom.name}`);

    // A special C2 headquarters' name, inside the frame (5.3.7.12, figure 14).
    if (values.AA?.trim() && graphics.includes('AA')) {
        const text = rowText(['AA'], values, problems);
        layers.push({svg: textSvg(OCTAGON.cx, OCTAGON.cy + size * 0.35, text, 'middle', style, size, false), box: [OCTAGON.cx - textWidth(text, size) / 2, OCTAGON.cy - size, textWidth(text, size), size * 1.3]});
    }

    // Over the frame: C for air and space, then the engagement bar on top of everything (5.3.7.15).
    let top = Math.min(fy, ...layers.map((l) => l.box[1]));
    if (layout.top) {
        const text = rowText(layout.top, values, problems);
        if (text) {
            const b = top - GAP;
            layers.push({svg: textSvg(OCTAGON.cx, b, text, 'middle', style, size), box: [OCTAGON.cx - textWidth(text, size) / 2, b - size, textWidth(text, size), size * 1.25], backdrop: 'top', identity: sidc.standardIdentity});
            top = b - size;
        }
    }
    if (values.AO?.trim() && graphics.includes('AO')) {
        const text = rowText(['AO'], values, problems);
        const w = Math.max(textWidth(text, size * 0.85) + 24, 120);
        const bar = ROW * ts;
        const y = top - GAP - bar;
        const fill = options.engagementColor ?? (paint.fill === 'none' ? '#ffffff' : paint.fill);
        layers.push({
            svg:
                `<rect x="${round(OCTAGON.cx - w / 2)}" y="${round(y)}" width="${round(w)}" height="${round(bar)}" fill="${fill}" stroke="${paint.frameLine}" stroke-width="4"/>` +
                textSvg(OCTAGON.cx, y + bar / 2 + size * 0.3, text, 'middle', {...style, halo: 0}, size * 0.85),
            box: [OCTAGON.cx - w / 2, y, w, bar],
        });
    }

    // Direction of movement (5.3.7.9): land symbols an angled arrow down from the bottom of the frame
    // (from the foot of a headquarters staff), everything else an arrow from the center.
    if (typeof given.Q === 'number' && Number.isFinite(given.Q) && graphics.includes('Q')) {
        const isHq = anchor.y > OCTAGON.cy + 1;
        let start: {x: number; y: number};
        let stem = '';
        if (layout.land) {
            const bottom = Math.max(fy + fh, ...layers.filter((l) => l.box[0] < OCTAGON.cx && l.box[0] + l.box[2] > OCTAGON.cx).map((l) => l.box[1] + l.box[3]));
            start = isHq ? anchor : {x: OCTAGON.cx, y: bottom + OCTAGON.height * 0.35};
            if (!isHq) stem = `<line x1="${OCTAGON.cx}" y1="${round(fy + fh)}" x2="${OCTAGON.cx}" y2="${round(start.y)}" stroke="${paint.frameLine}" stroke-width="8"/>`;
        } else start = {x: OCTAGON.cx, y: OCTAGON.cy};
        const arrow = arrowSvg(start, given.Q, OCTAGON.height * 0.75, paint.frameLine);
        layers.push({svg: stem + arrow.svg, box: unionBox(arrow.box, [OCTAGON.cx - 4, fy + fh, 8, start.y - (fy + fh)])});
    }

    // Speed leader (5.3.7.13.3): a line from the center, its length given in pixels.
    if (given.AJ && Number.isFinite(given.AJ.direction) && given.AJ.length > 0 && graphics.includes('AJ')) {
        const len = given.AJ.length / scale;
        const r = (given.AJ.direction * Math.PI) / 180;
        const end = {x: OCTAGON.cx + Math.sin(r) * len, y: OCTAGON.cy - Math.cos(r) * len};
        layers.push({
            svg: `<line x1="${OCTAGON.cx}" y1="${OCTAGON.cy}" x2="${round(end.x)}" y2="${round(end.y)}" stroke="${paint.frameLine}" stroke-width="8"/>`,
            box: unionBox([OCTAGON.cx, OCTAGON.cy, 0, 0], [end.x, end.y, 0, 0]),
        });
    }
}

/**
 * A set-25 point's amplifiers, where its Appendix L template puts them: each field at the same place
 * relative to the drawing as on the template. A point with no template (eleven, whose template the
 * standard prints so it cannot be read) writes T to the right and W to the left.
 */
function amplifyPoint(sidc: NumericSidc, iconBox: readonly [number, number, number, number] | undefined, iconSvg: string | undefined, layers: Layer[], options: SymbolOptions, problems: string[], fieldsOut: string[]): void {
    const given = options.amplifiers ?? {};
    const values = textValues(given, options, problems);
    const template = POINT_TEMPLATES_2525E[sidc.entityCode];
    // N, the hostile indicator, is "ENY" on a hostile control measure whose template has it.
    const hostile = sidc.standardIdentity === '5' || sidc.standardIdentity === '6';
    if (values.N === undefined && hostile && template?.fields.some((f) => f[0] === 'N')) values.N = 'ENY';
    const box = iconBox ?? [OCTAGON.x, OCTAGON.y, OCTAGON.width, OCTAGON.height];
    const scale = (options.size ?? 50) / OCTAGON.height;
    const textColor = identityColor(options.textColor, sidc.standardIdentity);
    let style: TextStyle = {color: textColor ?? ink(options), font: options.font ?? 'sans-serif', halo: (options.textHalo ?? 0) / scale, haloColor: options.textHaloColor ?? halo(options)};
    let size = FONT_SIZE * textScaleOf(options);
    // A field the template writes as part of the symbol (Key Terrain's T beside its K) takes the
    // symbol's own text: its color, size and weight, inside the drawing, with no halo.
    const own = template?.inline ? /<text\b([^>]*)>/.exec(iconSvg ?? '')?.[1] : undefined;
    if (own) {
        const attr = (name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(own)?.[1];
        style = {...style, color: textColor ?? attr('fill') ?? style.color, halo: 0, weight: attr('font-weight')};
        size = Number(attr('font-size')) || FONT_SIZE;
    }
    // A template with no field boxes takes no fields (Appendix L shows every field a point has); one this
    // library has no template for takes T right and W left.
    const fields: readonly (readonly [string, number, number, 's' | 'm' | 'e', number])[] = template
        ? template.fields
        : [
              ['T', 1.1, 0.5, 's', 0.2],
              ['W', -0.1, 0.5, 'e', 0.2],
          ];
    const used = new Set<string>();
    for (const [field] of fields) if (!fieldsOut.includes(field)) fieldsOut.push(field);
    // AP1, the target number's extension, is written after AP wherever AP has a place (Table VI).
    if (fieldsOut.includes('AP')) fieldsOut.splice(fieldsOut.indexOf('AP') + 1, 0, 'AP1');
    // N is written for a hostile point, not given; every other field must have a place.
    unplacedFields(given, fieldsOut, "this control measure's template", problems, ['N']);
    invalidValues(given, fieldsOut, problems, true, !options.keepTextCase);
    for (const [field, fx, fy, align] of fields) {
        if (used.has(field)) continue;
        used.add(field);
        // Q on a template (the CBRN events' drift) is the direction of movement: an arrow from its box.
        if (field === 'Q') {
            if (typeof given.Q === 'number' && Number.isFinite(given.Q)) {
                const arrow = arrowSvg({x: box[0] + fx * box[2], y: box[1] + fy * box[3]}, given.Q, OCTAGON.height * 0.5, identityColor(options.iconColor, sidc.standardIdentity) ?? ink(options));
                layers.push(arrow);
            }
            continue;
        }
        // T1 on a point is its servicing unit, seven characters at most (Table VI); on a line, thirty.
        const pointValues = field === 'T1' && textLength(values.T1 ?? '') > POINT_T1_LENGTH ? {...values, T1: cutText(values.T1!, POINT_T1_LENGTH)} : values;
        if (pointValues !== values) problems.push(`field T1 is longer than Table VI's ${POINT_T1_LENGTH} characters for a point; cut`);
        let text = field in MAX_LENGTH ? rowText([field as TextField], pointValues, problems) : (values[field as TextField] ?? '');
        const extension = field === 'AP' && text ? rowText(['AP1'], values, problems).replace(/^-/, '') : '';
        if (extension) text = `${text}-${extension}`;
        if (!text) continue;
        const x = box[0] + fx * box[2];
        const y = box[1] + fy * box[3] + size * 0.35;
        const anchor = align === 's' ? 'start' : align === 'e' ? 'end' : 'middle';
        const w = (textWidth(text) * size) / FONT_SIZE;
        const x0 = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
        // A field inside the drawing (a pin's letters) is the symbol's to frame: no box behind it.
        const inside = x0 >= box[0] && x0 + w <= box[0] + box[2] && y - size >= box[1] && y <= box[1] + box[3];
        layers.push({svg: textSvg(x, y, text, anchor, style, size, !own), box: [x0, y - size, w, size * 1.25], ...(own || inside ? {} : {backdrop: `field:${field}`, identity: sidc.standardIdentity})});
    }
}

/** Table VI: T1 on a point (its purpose or servicing unit) is at most seven characters. */
const POINT_T1_LENGTH = 7;

/**
 * Says which given values Table VI does not allow: off its list, out of its format, or not a country. The
 * value is judged as it is drawn: in upper case unless the case is kept.
 */
function invalidValues(given: Amplifiers, placed: readonly string[], problems: string[], point = false, upper = false): void {
    for (const [field, raw] of Object.entries(given)) {
        if (typeof raw !== 'string' || raw === '' || !placed.includes(field)) continue;
        const value = upper ? raw.toUpperCase() : raw;
        // Over-long values are cut and said so where they are written; here, everything else.
        const capped = MAX_LENGTH[field as TextField] ?? (point && field === 'T1' ? POINT_T1_LENGTH : undefined);
        const why = validateAmplifier(field, capped && textLength(value) > capped ? cutText(value, capped) : value, {point});
        if (why && !why.includes('at most')) problems.push(`field ${field} "${value}": ${why}`);
    }
}

/**
 * The text fields given, as written: upper case unless `keepTextCase` (5.3.7), and a value that is not
 * text reported and left out (it once vanished in silence).
 */
function textValues(given: Amplifiers, options: SymbolOptions, problems: string[]): Partial<Record<TextField, string>> {
    const values: Partial<Record<TextField, string>> = {};
    for (const [k, v] of Object.entries(given)) {
        if (k === 'Q' || k === 'AJ' || (MAP_AMPLIFIERS as readonly string[]).includes(k) || v === undefined || v === null) continue;
        if (typeof v !== 'string') {
            problems.push(`field ${k} is text, not ${typeof v}: not drawn`);
            continue;
        }
        values[k as TextField] = options.keepTextCase ? v : v.toUpperCase();
    }
    return values;
}

/** The placement figure each frame shape's amplifiers follow (Table A-LX), named in a problem. */
const FIGURES: Readonly<Record<string, string>> = {
    '0': 'the land unit figure, E-3',
    '1': 'Figure C-2, space',
    '2': 'Figure D-3, air',
    '3': 'Figure E-3, land unit',
    '4': 'Figure E-4, land equipment',
    '5': 'Figure E-5, land installation',
    '6': 'Figure F-2, dismounted individual',
    '7': 'Figure H-3, sea subsurface',
    '8': 'Figure I-2, activities',
    '9': 'Figure K-2, cyberspace',
    A: 'Figure G-2, sea surface',
};

/**
 * Says which given fields have no place on the symbol: a field asked for and silently left off looks
 * like a drawing error. The fields drawn on the map (AH, AI, AK) are not this drawing's to place.
 */
function unplacedFields(given: Amplifiers, placed: readonly string[], where: string, problems: string[], alsoAllowed: readonly string[] = []): void {
    const unplaced = Object.entries(given)
        .filter(([k, v]) => v !== undefined && v !== '' && !placed.includes(k) && !alsoAllowed.includes(k) && !(MAP_AMPLIFIERS as readonly string[]).includes(k))
        .map(([k]) => k);
    if (unplaced.length) problems.push(`${where} has no place for ${unplaced.join(', ')}: not drawn`);
}

/** An arrow from `start` at `bearing` degrees clockwise from north (up), `length` long, with an open head. */
function arrowSvg(start: {x: number; y: number}, bearing: number, length: number, color: string): {svg: string; box: [number, number, number, number]} {
    const r = (bearing * Math.PI) / 180;
    const dx = Math.sin(r);
    const dy = -Math.cos(r);
    const end = {x: start.x + dx * length, y: start.y + dy * length};
    const head = 30;
    const wing = (sign: number) => {
        const a = r + Math.PI + (sign * Math.PI) / 7;
        return {x: end.x + Math.sin(a) * head, y: end.y - Math.cos(a) * head};
    };
    const [w1, w2] = [wing(1), wing(-1)];
    const svg =
        `<line x1="${round(start.x)}" y1="${round(start.y)}" x2="${round(end.x)}" y2="${round(end.y)}" stroke="${color}" stroke-width="8"/>` +
        `<polygon points="${round(end.x)},${round(end.y)} ${round(w1.x)},${round(w1.y)} ${round(w2.x)},${round(w2.y)}" fill="${color}" stroke="${color}" stroke-width="4"/>`;
    return {svg, box: unionBox(unionBox([start.x, start.y, 0, 0], [end.x, end.y, 0, 0]), unionBox([w1.x, w1.y, 0, 0], [w2.x, w2.y, 0, 0]))};
}

function unionBox(a: readonly [number, number, number, number], b: readonly [number, number, number, number]): [number, number, number, number] {
    const x0 = Math.min(a[0], b[0]);
    const y0 = Math.min(a[1], b[1]);
    return [x0, y0, Math.max(a[0] + a[2], b[0] + b[2]) - x0, Math.max(a[1] + a[3], b[1] + b[3]) - y0];
}

/**
 * The letter beside an exercise or simulation frame (Tables II and III): X for exercise, J for a
 * Joker and K for a Faker (exercise suspect and hostile), S for simulation.
 */
function contextLetter(context: string, standardIdentity: string): string | undefined {
    if (context === '1') return standardIdentity === '5' ? 'J' : standardIdentity === '6' ? 'K' : 'X';
    if (context === '2') return 'S';
    return undefined;
}

/** The letter just off the frame's upper right corner, about a fifth of the octagon high, as Tables II and III place it. */
function contextLetterLayer(letter: string, frame: readonly [number, number, number, number], color: string): Layer {
    const size = 68; // cap height about a fifth of the octagon, as the X stands beside Table II's frames
    const x = frame[0] + frame[2] + 6;
    const baseline = frame[1] + size * 0.75;
    return {
        svg: `<text x="${round(x)}" y="${round(baseline)}" font-family="sans-serif" font-size="${size}" fill="${color}" stroke="none" data-halo="true">${letter}</text>`,
        box: [x, frame[1], size * 0.75 * letter.length, size],
    };
}

/** The headquarters / task force / dummy marks for one frame family and frame: the combined drawing, or its pieces. */
function hqParts(parts: Readonly<Record<string, Part>>, familyKey: string, set: string, flags: number, separate = false): Part[] | undefined {
    const whole = separate ? undefined : parts[`${familyKey}${set}${flags}`];
    if (whole) return [whole];
    const pieces = [1, 2, 4].filter((bit) => flags & bit).map((bit) => parts[`${familyKey}${set}${bit}`]);
    return pieces.every(Boolean) ? (pieces as Part[]) : undefined;
}

/** The staff length asked for, as a multiple of the standard's, or 1 with a problem when it is out of range. */
function staffScale(k: number | undefined, problems: string[]): number {
    if (k === undefined || k === 1) return 1;
    if (!(typeof k === 'number' && k >= 0.25 && k <= 3)) {
        problems.push(`hqStaffLength ${String(k)} is not from 0.25 to 3: drawn at the standard length`);
        return 1;
    }
    problems.push(`headquarters staff ${k}x the standard length of one octagon height (5.3.7.1)`);
    return k;
}

/**
 * A headquarters mark with its staff (the vertical line reaching below the frame) `k` times as far below
 * it. The standard's staff ends one octagon height below the frame (5.3.7.1), so its foot moves by
 * (1 - k) octagon heights.
 */
function scaleStaff(p: Part, k: number): Part {
    let moved = 0;
    const svg = p[4].replace(/<line\b[^>]*>/g, (tag) => {
        const n = (a: string) => Number(new RegExp(`\\b${a}="([-\\d.]+)"`).exec(tag)?.[1]);
        const [x1, x2, y1, y2] = [n('x1'), n('x2'), n('y1'), n('y2')];
        if (!(Math.abs(x1 - x2) < 0.01 && Math.max(y1, y2) > 600)) return tag;
        const which = y2 >= y1 ? 'y2' : 'y1';
        const foot = Math.max(y1, y2);
        const next = round(foot - (1 - k) * OCTAGON.height);
        moved = Math.max(moved, foot - next);
        return tag.replace(new RegExp(`\\b${which}="[-\\d.]+"`), `${which}="${next}"`);
    });
    return [p[0], p[1], p[2], Math.max(1, p[3] - moved), svg];
}

/** The foot of a headquarters staff: the lowest point of a vertical line reaching below the frame. */
function staffFoot(svg: string): {x: number; y: number} | undefined {
    let foot: {x: number; y: number} | undefined;
    for (const m of svg.matchAll(/<line[^>]*\bx1="([\d.]+)"[^>]*\bx2="([\d.]+)"[^>]*\by1="([\d.]+)"[^>]*\by2="([\d.]+)"/g)) {
        const [x1, x2, y1, y2] = m.slice(1).map(Number);
        if (Math.abs(x1 - x2) < 0.01 && Math.max(y1, y2) > 600 && (!foot || Math.max(y1, y2) > foot.y)) foot = {x: x1, y: Math.max(y1, y2)};
    }
    return foot;
}

/**
 * A part in `color` where it draws black; `white`, when given, replaces its white fills too (an
 * unframed civilian icon takes its identity's color, Table XIV). Unfilled parts draw lines only, so
 * a part with neither fill nor stroke given fills black, the SVG default: that becomes `color` too.
 */
/** How much of the room an enlarged icon takes, so it does not touch the frame. */
const ENLARGED_MARGIN = 0.9;

/**
 * A main icon enlarged within the bounding octagon (5.3.1.2) to `scale` times its size, or as large as
 * fits (`'fit'`): the room is the octagon, or the octagon less the sector a shown modifier takes, and the
 * icon is centered in it. Its strokes keep their width. Two modifiers shown leave it as it is, and so does
 * a size the room cannot take beyond the standard's; `problem` says when a size given was not drawn.
 */
/** Each part's enlargements, by the sectors shown and the scale asked: the search for the room is the costly part. */
const enlargements = new WeakMap<Part, Map<string, {icon: Part; problem?: string}>>();

function enlargeIcon(icon: Part, shownSectors: readonly number[], scale: number | 'fit'): {icon: Part; problem?: string} {
    const key = `${shownSectors.join(',')}|${scale}`;
    let byKey = enlargements.get(icon);
    const known = byKey?.get(key);
    if (known) return known;
    const result = enlargeIconOnce(icon, shownSectors, scale);
    if (!byKey) enlargements.set(icon, (byKey = new Map()));
    if (byKey.size >= 16) byKey.delete(byKey.keys().next().value!);
    byKey.set(key, result);
    return result;
}

function enlargeIconOnce(icon: Part, shownSectors: readonly number[], scale: number | 'fit'): {icon: Part; problem?: string} {
    if (shownSectors.length > 1) return {icon, ...(scale !== 'fit' ? {problem: `iconScale ${scale} not applied: both sector modifiers are shown (5.3.1.2)`} : {})};
    const top = shownSectors.includes(1) ? SECTOR_1_BOTTOM : 273;
    const bottom = shownSectors.includes(2) ? SECTOR_2_TOP : 516;
    const [x, y, w, h, svg] = icon;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const ty = (top + bottom) / 2;
    const fits = (k: number) => {
        const hw = (w * k) / 2;
        const hh = (h * k) / 2;
        if (ty - hh < top || ty + hh > bottom) return false;
        return [[cx - hw, ty - hh], [cx + hw, ty - hh], [cx + hw, ty + hh], [cx - hw, ty + hh]].every(([px, py]) => insideOctagon(px, py));
    };
    let lo = 0;
    let hi = 4;
    for (let i = 0; i < 30; i++) {
        const mid = (lo + hi) / 2;
        if (fits(mid)) lo = mid;
        else hi = mid;
    }
    const largest = lo * ENLARGED_MARGIN;
    const k = scale === 'fit' ? largest : Math.min(scale, largest);
    const problem =
        scale === 'fit' || scale <= largest
            ? undefined
            : largest <= 1
              ? `iconScale ${scale} not applied: the icon already reaches the bounding octagon (5.3.1.2)`
              : `iconScale ${scale} reduced to ${Math.floor(largest * 100) / 100} to stay within the bounding octagon (5.3.1.2)`;
    if (k <= 1) return {icon, ...(problem ? {problem} : {})};
    const thin = svg.replace(/stroke-width="([\d.]+)"/g, (_m, v) => `stroke-width="${round(Number(v) / k)}"`);
    return {
        icon: [
            round(cx - (w * k) / 2),
            round(ty - (h * k) / 2),
            round(w * k),
            round(h * k),
            `<g transform="translate(${round(cx)} ${round(ty)}) scale(${round(k * 1000) / 1000}) translate(${round(-cx)} ${round(-cy)})">${thin}</g>`,
        ],
        ...(problem ? {problem} : {}),
    };
}

/** A drawing whose heaviest line is under `min` (part units) with every line thickened by the same factor to reach it. */
function legibleLines(p: Part, min: number): Part {
    let heaviest = heaviestByPart.get(p);
    if (heaviest === undefined) heaviestByPart.set(p, (heaviest = heaviestStroke(p[4])));
    if (!heaviest || heaviest >= min) return p;
    const k = min / heaviest;
    return [p[0], p[1], p[2], p[3], p[4].replace(/stroke-width="([\d.]+)"/g, (_m, v: string) => `stroke-width="${round(Number(v) * k)}"`)];
}

/** Each part's heaviest line, measured once: parts are fixed drawings. */
const heaviestByPart = new WeakMap<Part, number>();

/** The heaviest colored line a drawing draws, in part units: each stroke-width under the scale its groups apply. */
function heaviestStroke(svg: string): number {
    const stack = [1];
    let max = 0;
    for (const [, close, name, attrs, self] of svg.matchAll(/<(\/?)([a-z]+)\b([^>]*?)(\/?)>/g)) {
        if (close) {
            if (name === 'g') stack.pop();
            continue;
        }
        let k = stack[stack.length - 1];
        const t = /transform="([^"]*)"/.exec(attrs)?.[1] ?? '';
        for (const [, a, b] of t.matchAll(/scale\(([-\d.]+)(?:[ ,]+([-\d.]+))?\)/g)) k *= Math.sqrt(Math.abs(Number(a) * Number(b ?? a)));
        for (const [, m] of t.matchAll(/matrix\(([^)]*)\)/g)) {
            const [a, b, c, d] = m.trim().split(/[ ,]+/).map(Number);
            k *= Math.sqrt(Math.abs(a * d - b * c));
        }
        if (name === 'g' && !self) stack.push(k);
        const w = /stroke-width="([\d.]+)"/.exec(attrs)?.[1];
        const stroke = /stroke="([^"]*)"/.exec(attrs)?.[1]?.toLowerCase();
        if (w && stroke !== 'none' && stroke !== '#ffffff' && stroke !== 'white') max = Math.max(max, Number(w) * k);
    }
    return max;
}

/** Each part's recolored drawings, by color: the same few colors are asked of the same parts over and over. */
const recolored = new WeakMap<Part, Map<string, string>>();

function iconLayer(p: Part, color: string, white?: string): Layer {
    if (color === '#000000' && !white) return {svg: p[4], box: [p[0], p[1], p[2], p[3]]};
    const key = white ? `${color}|${white}` : color;
    let byColor = recolored.get(p);
    let svg = byColor?.get(key);
    if (svg === undefined) {
        svg = recolor(p[4], color, white);
        if (!byColor) recolored.set(p, (byColor = new Map()));
        // A host's colors are unbounded; a part keeps its most recent few.
        if (byColor.size >= 16) byColor.delete(byColor.keys().next().value!);
        byColor.set(key, svg);
    }
    return {svg, box: [p[0], p[1], p[2], p[3]]};
}

function recolor(drawing: string, color: string, white?: string): string {
    let svg = drawing;
    if (color !== '#000000') {
        svg = svg.replace(/(fill|stroke)="#000000"/g, `$1="${color}"`);
        svg = svg.replace(/<(path|polygon|circle|ellipse|rect|text)(?![^>]*\bfill=)/g, `<$1 fill="${color}"`);
    }
    if (white) svg = svg.replace(/fill="#FFFFFF"/gi, `fill="${white}"`);
    return svg;
}

/** The building blocks' frame fills, matched in one pass. */
const FRAME_FILL = new RegExp(`fill="(?:${PART_FRAME_FILLS.join('|')})"`, 'g');

function recolorFrame(svg: string, fill: string, opacity: number, line: string): string {
    // One pass: replacing each building-block fill in turn re-matched a fill given as one of the later ones
    // (fillColor '#FF8080' with fillOpacity) and wrote fill-opacity twice, which no SVG reader accepts.
    const to = `fill="${fill}"${opacity < 1 && fill !== 'none' ? ` fill-opacity="${opacity}"` : ''}`;
    const s = svg.replace(FRAME_FILL, () => to);
    if (line === '#000000') return s;
    const lines = s.replace(/stroke="#000000"/g, () => `stroke="${line}"`);
    // The frame's own marks (the space cap, the cyberspace corner, the activity corners, the installation
    // bar) fill black, most by SVG default: in a frame color they take it too.
    if (line === 'none') return lines;
    return lines.replace(FRAME_MARK, (_m, tag?: string) => (tag ? `<${tag} fill="${line}"` : `fill="${line}"`));
}

/**
 * A frame for a dark background: its lines in `line` (white) and a dotted frame's white underlay (the
 * building blocks stroke it #FFFFFF under black dots) black, so the dots still alternate black and white.
 */
function darkFrame(svg: string, fill: string, opacity: number, line: string): string {
    const marked = svg.replace(/stroke="#FFFFFF"/gi, 'stroke="#UNDERLAY"');
    return recolorFrame(marked, fill, opacity, line).replace(/stroke="#UNDERLAY"/g, 'stroke="#000000"');
}

/** A frame mark's black: a near-black fill, or a shape with no fill of its own. */
const FRAME_MARK = /fill="#000(?:000|710)"|<(path|polygon|polyline|circle|ellipse|rect)(?![^>]*\bfill=)/g;

/** Table XI's bar: under the frame, its width, a quarter of the octagon's height deep (read off the plate). */
function conditionBar(frame: readonly [number, number, number, number], color: string, line: string): Layer {
    const [x, y, w, h] = frame;
    const top = y + h + 12;
    const height = OCTAGON.height * 0.2;
    return {
        svg: `<rect x="${x + 4}" y="${top}" width="${w - 8}" height="${round(height)}" fill="${color}" stroke="${line}" stroke-width="4"/>`,
        box: [x, top, w, height],
    };
}

/**
 * The host's decorators (`registerDecorator`), in registration order: over everything, or under the frame
 * with `below`. One that throws or draws what the outputs cannot is left out and named in a problem.
 */
function decorate(
    sidc: NumericSidc,
    options: SymbolOptions,
    layers: Layer[],
    drawn: {frame?: Box; icon?: Box; anchor: {x: number; y: number}; colors: {fill: string; frame: string; icon: string}},
    problems: string[],
    extensions: string[],
): void {
    const list = decorators();
    if (!list.length) return;
    let below = 0;
    for (const d of list) {
        try {
            if (d.accepts && !d.accepts(sidc)) continue;
            const all = layers.reduce<Box>((b, l) => unionBox(b, l.box), [OCTAGON.x, OCTAGON.y, OCTAGON.width, OCTAGON.height]);
            const out = decoration(
                d.draw({
                    sidc,
                    options,
                    octagon: [OCTAGON.x, OCTAGON.y, OCTAGON.width, OCTAGON.height],
                    ...(drawn.frame ? {frame: drawn.frame} : {}),
                    ...(drawn.icon ? {icon: drawn.icon} : {}),
                    drawn: all,
                    anchor: {...drawn.anchor},
                    colors: drawn.colors,
                    unitsPerPixel: OCTAGON.height / (options.size ?? 50),
                }),
            );
            if (out === undefined) continue;
            if (typeof out === 'string') {
                problems.push(`decorator "${d.name}" not drawn: ${out}`);
                continue;
            }
            const layer: Layer = {svg: out.svg, box: out.box};
            if (d.below) layers.splice(below++, 0, layer);
            else layers.push(layer);
            extensions.push(`decorator:${d.name}`);
        } catch (e) {
            problems.push(`decorator "${d.name}" failed: ${e instanceof Error ? e.message : String(e)}`);
        }
    }
}

function toSvg(layers: Layer[], anchor: {x: number; y: number}, options: SymbolOptions, problems: string[], fields: readonly string[] = [], extensions: readonly string[] = []): RenderedSymbol {
    if (!layers.length) return empty(problems);
    let [x0, y0, x1, y1] = [OCTAGON.x, OCTAGON.y, OCTAGON.x + OCTAGON.width, OCTAGON.y + OCTAGON.height];
    for (const {box} of layers) {
        x0 = Math.min(x0, box[0]);
        y0 = Math.min(y0, box[1]);
        x1 = Math.max(x1, box[0] + box[2]);
        y1 = Math.max(y1, box[1] + box[3]);
    }
    const scale = (options.size ?? 50) / OCTAGON.height;
    const outline = Math.max(0, options.outlineWidth ?? 0) / scale;
    // Heavier lines reach further out: half the frame's 17-unit stroke, scaled.
    const weight = options.lineWeight !== undefined && options.lineWeight > 0 ? options.lineWeight : 1;
    const pad = PAD + outline + Math.max(0, weight - 1) * 8.5;
    [x0, y0, x1, y1] = [x0 - pad, y0 - pad, x1 + pad, y1 + pad];
    // A square with the anchor at its middle, for hosts that center an image on its point.
    if (options.centerOnAnchor) {
        const half = Math.max(anchor.x - x0, x1 - anchor.x, anchor.y - y0, y1 - anchor.y);
        [x0, y0, x1, y1] = [anchor.x - half, anchor.y - half, anchor.x + half, anchor.y + half];
    }
    const width = round((x1 - x0) * scale);
    const height = round((y1 - y0) * scale);
    let body = backdrops(layers, options) + layers.map((l) => l.svg).join('');
    // Every text halo under every text: rows sit closer than a halo reaches, so a halo drawn after the row
    // above it would cover that row's lower edge. They go where the first one was, above the frame and icon.
    const halos = body.includes('data-text-halo') ? (body.match(TEXT_HALO) ?? []) : [];
    if (halos.length > 1) {
        const first = body.indexOf(halos[0]!);
        const rest = body.replace(TEXT_HALO, '');
        body = rest.slice(0, first) + halos.join('') + rest.slice(first);
    }
    // Every stroke but text's (a text's stroke is its halo).
    if (weight !== 1) body = body.replace(/<(?!text\b)([a-z]+)\b([^>]*?)stroke-width="([\d.]+)"/g, (_m, tag, before, w) => `<${tag}${before}stroke-width="${round(Number(w) * weight)}"`);
    const halo = outline
        ? `<g fill="none" stroke="${options.outlineColor ?? '#ffffff'}" stroke-width="${round(outline * 2)}" stroke-linejoin="round">${stripPaint(body)}</g>`
        : '';
    const svg =
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${round(x0)} ${round(y0)} ${round(x1 - x0)} ${round(y1 - y0)}">` +
        halo +
        body +
        '</svg>';
    const px = (v: number, from: number) => round((v - from) * scale);
    return {
        svg,
        width,
        height,
        anchor: {x: px(anchor.x, x0), y: px(anchor.y, y0)},
        octagon: {x: px(OCTAGON.x, x0), y: px(OCTAGON.y, y0), width: round(OCTAGON.width * scale), height: round(OCTAGON.height * scale)},
        problems,
        fields,
        extensions,
    };
}

const TEXT_HALO = /<text [^>]*data-text-halo="true"[^>]*>[^<]*<\/text>/g;

/** Room round amplifier text inside its backdrop, and the backdrop's corner radius, in part units. */
const BACKDROP_PAD = 8;
const BACKDROP_RADIUS = 8;

/**
 * `textBackdrop`: one rounded box behind each block of amplifier text outside the frame (a column, the
 * text over the frame, a control measure's field), under everything else drawn.
 */
function backdrops(layers: readonly Layer[], options: SymbolOptions): string {
    const b = options.textBackdrop;
    if (!b) return '';
    const look = b === true ? {} : b;
    const blocks = new Map<string, [number, number, number, number]>();
    let identity = '';
    for (const l of layers) {
        if (!l.backdrop) continue;
        identity ||= l.identity ?? '';
        const [x, y, w, h] = l.box;
        const known = blocks.get(l.backdrop);
        blocks.set(l.backdrop, known ? [Math.min(known[0], x), Math.min(known[1], y), Math.max(known[2], x + w), Math.max(known[3], y + h)] : [x, y, x + w, y + h]);
    }
    const fill = identityColor(look.color, identity) ?? halo(options);
    const opacity = look.opacity !== undefined && Number.isFinite(look.opacity) ? Math.min(1, Math.max(0, look.opacity)) : 0.85;
    const border = identityColor(look.borderColor, identity);
    const stroke = border ? ` stroke="${border}" stroke-width="3"` : '';
    let out = '';
    for (const [x0, y0, x1, y1] of blocks.values()) {
        // A path with arc corners, not a rect's rx, which the canvas and map readers do not take.
        const [l, t, r, btm, k] = [round(x0 - BACKDROP_PAD), round(y0 - BACKDROP_PAD), round(x1 + BACKDROP_PAD), round(y1 + BACKDROP_PAD), BACKDROP_RADIUS];
        const d = `M${l + k} ${t}H${r - k}A${k} ${k} 0 0 1 ${r} ${t + k}V${btm - k}A${k} ${k} 0 0 1 ${r - k} ${btm}H${l + k}A${k} ${k} 0 0 1 ${l} ${btm - k}V${t + k}A${k} ${k} 0 0 1 ${l + k} ${t}Z`;
        out += `<path d="${d}" fill="${fill}"${opacity !== 1 ? ` fill-opacity="${opacity}"` : ''}${stroke} data-text-backdrop="true"/>`;
    }
    return out;
}

/** The same drawing with its own paint removed, so a halo group's stroke applies. */
function stripPaint(svg: string): string {
    return svg.replace(/ (fill|stroke|fill-opacity|stroke-width)="[^"]*"/g, '').replace(/<text /g, '<text fill="none" ');
}

/**
 * MIL-STD-2525E 5.3.5's invalid symbol (Figure 12): an inverted question mark within a yellow clover frame,
 * drawn for a code that cannot be read or translated, at the size and in the colors the options ask
 * (monochrome and unfilled as for any frame). It takes no amplifiers; `problems` says what was wrong.
 */
function invalidSymbol(problems: string[], options: SymbolOptions): RenderedSymbol {
    const frame = PARTS_2525E['0_13_0'];
    const mark = PARTS_2525E.invalid;
    const given = Object.keys(options.amplifiers ?? {}).filter((k) => options.amplifiers![k as keyof Amplifiers] !== undefined);
    if (given.length) problems = [...problems, `the invalid symbol has no place for ${given.join(', ')}: not drawn`];
    const mono = options.monochrome;
    const line = mono ?? (options.unfilled ? unfilledColor('1') : ink(options));
    const fill = mono || options.unfilled ? 'none' : fillColor('1', options.colorMode ?? 'light');
    const layers: Layer[] = [
        {svg: recolorFrame(frame[4], fill, 1, line), box: [frame[0], frame[1], frame[2], frame[3]]},
        iconLayer(mark, line),
    ];
    return {...toSvg(layers, {x: OCTAGON.cx, y: OCTAGON.cy}, {size: options.size, outlineWidth: options.outlineWidth, outlineColor: options.outlineColor, centerOnAnchor: options.centerOnAnchor}, problems), invalid: true};
}

function empty(problems: string[]): RenderedSymbol {
    return {svg: '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0"/>', width: 0, height: 0, anchor: {x: 0, y: 0}, octagon: {x: 0, y: 0, width: 0, height: 0}, problems, fields: [], extensions: []};
}

const round = (v: number) => Math.round(v * 100) / 100;

/** One amplifier a symbol has a place for, and what Table VI says it holds. */
export interface AmplifierField {
    /** Its Table VI field letter. */
    readonly field: string;
    /** `text` is written beside the symbol; `graphic` is drawn (Q, AJ); `map` is drawn on the map in map units (AH, AI, AK). */
    readonly kind: 'text' | 'graphic' | 'map';
    /** Table VI's title for it. */
    readonly title?: string;
    /** Table VI's maximum length, for a text field that states one: longer text is cut. */
    readonly maxLength?: number;
    /** Table VI's list of values: the field takes one of these (AS: the GENC country codes). */
    readonly values?: readonly AmplifierValue[];
    /** Table VI's format in words, for a field it gives one; `validateAmplifier` checks it. */
    readonly format?: string;
}

const GRAPHIC_TITLES: Readonly<Record<string, string>> = {
    Q: 'Direction of movement',
    AJ: 'Speed leader',
    AH: 'Area of uncertainty',
    AI: 'Dead reckoning trailer',
    AK: 'Pairing line',
};

let countryValues: readonly AmplifierValue[] | undefined;

/**
 * The amplifiers a symbol has a place for, in the order its placement figure or template lays them
 * out, with what Table VI says each holds: what an editor should offer for it, and no more. A field
 * not listed is not drawn.
 */
export function amplifierFields(sidc: string, options: Pick<SymbolOptions, 'standard' | 'letterStandard'> = {}): readonly AmplifierField[] {
    const r = renderSymbol(sidc, {standard: options.standard, letterStandard: options.letterStandard, size: 20});
    const set = SYMBOL_SETS.get(r);
    const point = set === '25';
    const out: AmplifierField[] = r.fields.map((field) => {
        if (field === 'Q' || field === 'AJ') return {field, kind: 'graphic', title: GRAPHIC_TITLES[field]};
        const spec = AMPLIFIER_SPECS[field as TextField];
        const maxLength = point && field === 'T1' ? POINT_T1_LENGTH : MAX_LENGTH[field as TextField];
        const values = field === 'AS' ? (countryValues ??= GENC_COUNTRIES.map((c) => ({value: c[1], label: `${c[1]} ${c[3]}`}))) : spec?.values;
        return {field, kind: 'text', ...(spec ? {title: spec.title} : {}), ...(maxLength ? {maxLength} : {}), ...(values ? {values} : {}), ...(spec?.format ? {format: spec.format} : {})};
    });
    // The map draws them for a drawn symbol whose set Table VI gives them (AK: any framed symbol; mine warfare takes none, H.7.1).
    if (set && set !== '36' && r.width > 0)
        for (const field of MAP_AMPLIFIERS) {
            const sets = MAP_FIELD_SETS[field];
            if (sets ? sets.includes(set) : !point) out.push({field, kind: 'map', title: GRAPHIC_TITLES[field]});
        }
    return out;
}
