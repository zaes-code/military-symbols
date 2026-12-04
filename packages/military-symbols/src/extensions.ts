/**
 * What a host adds to the standard's drawings: its own icons and sector modifiers, its own amplifier
 * placement, and decorators that draw on every symbol they accept. Each registration is checked when it
 * is made (a mistake throws there, not later on a map), returns a function that undoes it, and is named
 * in `RenderedSymbol.extensions` wherever it was used, so a house drawing is never mistaken for the
 * standard's. Frames are not open: their shapes carry the identity (5.3.1).
 */
import type {NumericSidc} from '@zaes/sidc';
import {getEntity, type Entity} from '@zaes/sidc/catalog';
import {LAYOUTS, MAX_LENGTH, type Layout, type Row} from './amplifiers.js';
import {largestFit, OCTAGON, SECTOR_1_BOTTOM, SECTOR_2_TOP} from './geometry.js';
import {PART_SETS} from './partSets.js';
import type {Part} from './parts/types.js';
import type {SymbolOptions} from './render.js';
import {normalizeColors, normalizeMarkup, svgBounds, svgIssues, type Box} from './svgBounds.js';

export type {Box} from './svgBounds.js';

/** The drawing sets a registration applies to. */
export type ExtensionStandard = '2525E' | '2525D';

/**
 * Where a registered drawing is put: `main`, the main sector (0.4L tall, centered, as the standard's main
 * icons are); `octagon`, as large as fits the bounding octagon (a full-octagon icon); `sector1` and
 * `sector2`, the top and bottom sectors, as the standard's modifiers sit; `none`, as given, in the parts'
 * 612 x 792 frame with the octagon centered on (306, 396).
 */
export type IconFit = 'main' | 'octagon' | 'sector1' | 'sector2' | 'none';

/** One drawing a host registers. Give `entity` for an icon, or `modifier` and `sector` for a sector modifier. */
export interface IconRegistration {
    /** The symbol set, two digits. Not needed for a common modifier (a three-character `modifier`). */
    readonly set?: string;
    /** An entity code, six digits (SIDC positions 11-16). */
    readonly entity?: string;
    /**
     * A sector modifier: two digits of the symbol set's own table, or three for a common modifier
     * (Tables A-IX and A-X), its identifier first (`104`).
     */
    readonly modifier?: string;
    readonly sector?: 1 | 2;
    /**
     * The drawing: SVG elements without the `<svg>` around them (`g`, `path`, `line`, `polyline`,
     * `polygon`, `rect`, `circle`, `ellipse`, `text`). Black (or no paint) takes the icon color, and white
     * the identity's color when drawn unframed, as the standard's icons do; other colors stay. Leave it
     * out, with `override: true` and a `style`, to keep the standard's drawing of a code and restyle it.
     */
    readonly svg?: string;
    /** The drawing's own coordinates, to fit from. Default: the box of what it draws. */
    readonly viewBox?: Box;
    /**
     * Where it goes. Default `none` when no `viewBox` is given (the drawing is in the parts' frame);
     * with one, `main` for an icon and the modifier's sector for a modifier.
     */
    readonly fit?: IconFit;
    /** Required to replace a drawing the standard has, so a mistyped code never does so silently. */
    readonly override?: boolean;
    /** A name for people (the picker, a map's display name). A code the standard lacks should have one. */
    readonly name?: string;
    /** Names from the entity down, for display: `['Drone Team', 'Reconnaissance']`. Default `[name]`. */
    readonly path?: readonly string[];
    /**
     * A house style for symbols with this icon, wherever they are drawn (maps included): it takes the place
     * of the display options' colors and line weight for them alone, so the standard's symbols beside them
     * keep their doctrinal colors. Give colors per identity to keep the identity readable. Monochrome and
     * unfilled display still apply. Icons only, not sector modifiers. `iconScale` sets this code's icon
     * size in place of the display options' (`{iconScale: 1.4}`: 1.4 times the standard size).
     */
    readonly style?: IconStyle;
}

/** What a registered icon's house style may set. */
export type IconStyle = Pick<SymbolOptions, 'frameColor' | 'fillColor' | 'fillOpacity' | 'iconColor' | 'textColor' | 'lineWeight' | 'iconScale'>;

const STYLE_KEYS: readonly (keyof IconStyle)[] = ['frameColor', 'fillColor', 'fillOpacity', 'iconColor', 'textColor', 'lineWeight', 'iconScale'];
const COLOR_KEYS = new Set(['pending', 'unknown', 'assumedFriend', 'friend', 'neutral', 'suspect', 'hostile']);

/** What is wrong with a house style, if anything. */
function styleIssues(style: IconStyle): string[] {
    const out: string[] = [];
    if (!style || typeof style !== 'object') return ['style must be an object'];
    for (const [k, v] of Object.entries(style)) {
        if (v === undefined) continue;
        if (!(STYLE_KEYS as readonly string[]).includes(k)) out.push(`style.${k} is not one of ${STYLE_KEYS.join(', ')}`);
        else if (k === 'fillOpacity') {
            if (typeof v !== 'number' || !(v >= 0 && v <= 1)) out.push('style.fillOpacity must be from 0 to 1');
        } else if (k === 'lineWeight') {
            if (typeof v !== 'number' || !(v > 0)) out.push('style.lineWeight must be above 0');
        } else if (k === 'iconScale') {
            if (v !== 'fit' && !(typeof v === 'number' && v >= 1 && Number.isFinite(v))) out.push("style.iconScale must be 1 or more, or 'fit'");
        } else if (typeof v === 'object' && v !== null) {
            for (const [id, c] of Object.entries(v)) {
                if (!COLOR_KEYS.has(id)) out.push(`style.${k}.${id} is not a standard identity (${[...COLOR_KEYS].join(', ')})`);
                else if (typeof c !== 'string') out.push(`style.${k}.${id} must be a color`);
            }
        } else if (typeof v !== 'string') out.push(`style.${k} must be a color or one per identity`);
    }
    return out;
}

export interface RegisterIconsOptions {
    /** Which drawing sets it applies to. Default both. */
    readonly standard?: ExtensionStandard | 'both';
    /** Named in `RenderedSymbol.extensions`. Default `icons`. */
    readonly name?: string;
    /**
     * Reach 2525C, 2525B and APP-6(B) letter codes too: a letter code that converts to a registered code
     * draws the registered icon in place of its own (keeping its own frame), and takes the style. A
     * restyle with no drawing keeps the letter code's own icon and applies the style. Default false: letter
     * codes keep the look their standard prints.
     */
    readonly letterCodes?: boolean;
}

interface IconRecord {
    readonly id: number;
    /** The host's drawing; none for a restyle of the standard's drawing. */
    readonly part?: Part;
    readonly letterCodes?: boolean;
    readonly label: string;
    readonly iconType?: string;
    readonly entity?: Entity;
    readonly style?: IconStyle;
}

let version = 0;
let nextId = 1;
const listeners = new Set<() => void>();
const icons = new Map<string, IconRecord[]>();
const layouts: {id: number; name: string; layout: LayoutRegistration}[] = [];
const decoratorList: {id: number; decorator: Decorator}[] = [];

function changed(): void {
    version++;
    for (const l of [...listeners]) l();
}

/**
 * A number that changes whenever a registration is made or undone (or `refreshExtensions` is called).
 * Caches of drawn symbols (the map's glyphs and images) include it.
 */
export function extensionsVersion(): number {
    return version;
}

/** Marks every drawn symbol stale, for a decorator whose output depends on the host's own state. */
export function refreshExtensions(): void {
    changed();
}

/** Calls `listener` after every change to the registrations; returns a function that stops it. */
export function onExtensionsChange(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

const FIT_TARGETS: Readonly<Record<Exclude<IconFit, 'none'>, {cy: number; top: number; bottom: number; maxW: number; maxH: number}>> = {
    // The standard's main icons: 0.4L tall at most, 90% of them at most 206 units wide.
    main: {cy: OCTAGON.cy, top: SECTOR_1_BOTTOM, bottom: SECTOR_2_TOP, maxW: 206, maxH: OCTAGON.height * 0.4},
    // Full-octagon icons: inside the octagon with a margin (the standard's median is 191 tall).
    octagon: {cy: OCTAGON.cy, top: OCTAGON.y, bottom: OCTAGON.y + OCTAGON.height, maxW: Infinity, maxH: Infinity},
    // Sector modifiers sit at a median of y 318 (sector 1) and 472 (sector 2), at most about 65 tall.
    sector1: {cy: 314, top: OCTAGON.y, bottom: SECTOR_1_BOTTOM, maxW: 160, maxH: 65},
    sector2: {cy: 478, top: SECTOR_2_TOP, bottom: OCTAGON.y + OCTAGON.height, maxW: 140, maxH: 65},
};
const OCTAGON_MARGIN = 0.95;

const round = (v: number) => Math.round(v * 1000) / 1000;

/** A drawing as a part, fitted where it goes. */
function toPart(svg: string, fit: IconFit, viewBox: Box | undefined): Part | string {
    const issues = svgIssues(svg);
    if (issues.length) return issues.join('; ');
    const drawn = svgBounds(svg);
    if (!drawn) return 'it draws nothing';
    const markup = normalizeColors(normalizeMarkup(svg));
    if (fit === 'none') return [drawn[0], drawn[1], drawn[2], drawn[3], markup];
    const [sx, sy, sw, sh] = viewBox ?? drawn;
    if (!(sw > 0 || sh > 0)) return 'its box is empty';
    const t = FIT_TARGETS[fit];
    let k = largestFit(Math.max(sw, 1e-6), Math.max(sh, 1e-6), OCTAGON.cx, t.cy, t.top, t.bottom, t.maxW, t.maxH);
    if (fit === 'octagon') k *= OCTAGON_MARGIN;
    if (!(k > 0)) return 'it does not fit';
    // The source box's center on the target's center.
    const tx = OCTAGON.cx - (sx + sw / 2) * k;
    const ty = t.cy - (sy + sh / 2) * k;
    const box: Box = [drawn[0] * k + tx, drawn[1] * k + ty, drawn[2] * k, drawn[3] * k];
    return [round(box[0]), round(box[1]), round(box[2]), round(box[3]), `<g transform="translate(${round(tx)} ${round(ty)}) scale(${round(k)})">${markup}</g>`];
}

const ICON_TYPES: Readonly<Partial<Record<IconFit, string>>> = {main: 'Main', octagon: 'Full Octagon'};

function standardHas(standard: ExtensionStandard, key: string): boolean {
    const parts = PART_SETS[standard];
    if (!parts) return false;
    return key in parts || [0, 1, 2, 3].some((n) => `${key}_${n}` in parts) || `${key}_a` in parts;
}

/**
 * Registers a host's icons and sector modifiers, drawn in place of (or besides) the standard's wherever
 * a code names them, in every output: SVG, canvas, atlas, maps, picker. All entries are checked first and
 * nothing is registered if one is wrong (the error lists each). The latest registration of a code wins;
 * undoing it brings back the one before. Returns the function that undoes it.
 *
 *   registerIcons([{set: '10', entity: '190100', name: 'Drone Team', svg: '<path d="..."/>', viewBox: [0, 0, 100, 100]}]);
 */
export function registerIcons(entries: readonly IconRegistration[], options: RegisterIconsOptions = {}): () => void {
    const standards: ExtensionStandard[] = options.standard === '2525E' || options.standard === '2525D' ? [options.standard] : ['2525E', '2525D'];
    const source = options.name ?? 'icons';
    const errors: string[] = [];
    const pending: {key: string; record: Omit<IconRecord, 'id'>}[] = [];
    entries.forEach((e, i) => {
        const where = `entry ${i + 1}${e.entity ? ` (${e.set} ${e.entity})` : e.modifier ? ` (modifier ${e.set ?? ''} ${e.modifier})` : ''}`;
        const fail = (why: string) => errors.push(`${where}: ${why}`);
        if (!e || (e.svg !== undefined && typeof e.svg !== 'string')) return fail('svg must be SVG markup');
        if ((e.entity === undefined) === (e.modifier === undefined)) return fail('give either entity or modifier');
        const common = e.modifier !== undefined && /^\d{3}$/.test(e.modifier);
        if (!common && !/^\d{2}$/.test(e.set ?? '')) return fail('set must be two digits');
        if (e.set && ['45', '46', '47'].includes(e.set)) return fail(`symbol set ${e.set} is not drawn by this library`);
        let key: string;
        let label: string;
        if (e.entity !== undefined) {
            if (!/^\d{6}$/.test(e.entity)) return fail('entity must be six digits');
            key = `${e.set}${e.entity}`;
            label = `icon:${e.set} ${e.entity}`;
        } else {
            if (!/^\d{2,3}$/.test(e.modifier!)) return fail('modifier must be two digits, or three for a common modifier');
            if (e.sector !== 1 && e.sector !== 2) return fail('sector must be 1 or 2');
            key = common ? `${e.modifier}_${e.sector}` : `${e.set}${e.modifier}${e.sector}`;
            label = `modifier:${common ? '' : `${e.set} `}${e.modifier} sector ${e.sector}`;
        }
        const fit: IconFit = e.fit ?? (e.viewBox ? (e.entity !== undefined ? 'main' : e.sector === 2 ? 'sector2' : 'sector1') : 'none');
        if (!(fit in FIT_TARGETS) && fit !== 'none') return fail(`fit "${String(fit)}" is not one of main, octagon, sector1, sector2, none`);
        if (e.viewBox && !(e.viewBox.length === 4 && e.viewBox.every(Number.isFinite) && e.viewBox[2] > 0 && e.viewBox[3] > 0)) return fail('viewBox must be [x, y, width, height] with a positive size');
        const standardEntity = e.entity !== undefined ? getEntity(e.set!, e.entity) : undefined;
        const drawnBy = standards.filter((s) => standardHas(s, key));
        const existing = (standardEntity && standardEntity.kind !== 'hierarchy') || drawnBy.length > 0;
        if (existing && !e.override) return fail(`${drawnBy.join(' and ') || 'the standard'} draws ${standardEntity ? `${standardEntity.name} (${e.set} ${e.entity})` : 'this modifier'}; set override: true to replace it`);
        if (e.style !== undefined) {
            if (e.entity === undefined) return fail('style is for icons, not sector modifiers');
            const issues = styleIssues(e.style);
            if (issues.length) return fail(issues.join('; '));
        }
        // No drawing: a restyle of the standard's own drawing, which needs that drawing, an override and a style.
        if (e.svg === undefined) {
            if (e.entity === undefined) return fail('a sector modifier needs its svg');
            if (!drawnBy.length) return fail(`the standard draws nothing for ${e.set} ${e.entity}, so it needs an svg`);
            if (!e.override || !e.style) return fail('without an svg, give override: true and a style to restyle the standard drawing');
        }
        const part = e.svg === undefined ? undefined : toPart(e.svg, fit, e.viewBox);
        if (typeof part === 'string') return fail(part);
        const name = e.name ?? standardEntity?.name;
        const entity: Entity | undefined =
            e.entity !== undefined && (e.name || !standardEntity)
                ? {
                      symbolSet: e.set!,
                      code: e.entity,
                      name: name ?? `${e.set} ${e.entity}`,
                      path: e.path?.length ? [...e.path] : [name ?? `${e.set} ${e.entity}`],
                      kind: e.set === '25' ? 'point' : 'icon',
                      ...(ICON_TYPES[fit] ?? standardEntity?.iconType ? {iconType: ICON_TYPES[fit] ?? standardEntity?.iconType} : {}),
                  }
                : undefined;
        const restyle = part === undefined;
        const iconType = restyle ? standardEntity?.iconType : (ICON_TYPES[fit] ?? (fit === 'none' ? standardEntity?.iconType : undefined));
        // A size for the icon needs one that can be resized: a main icon with one drawing for every frame
        // (a drawing per frame family is made to sit against its frame).
        if (e.style?.iconScale !== undefined && (iconType !== 'Main' || (restyle && !drawnBy.every((s) => key in (PART_SETS[s] ?? {})))))
            return fail(`style.iconScale: ${standardEntity?.name ?? 'this icon'} is ${iconType !== 'Main' ? `not a main icon (${iconType ?? fit})` : 'drawn to its frame'} and keeps its standard size`);
        for (const s of standards)
            pending.push({
                key: `${s}|${key}`,
                record: {
                    ...(part ? {part} : {}),
                    label: `${restyle ? label.replace(/^icon:/, 'style:') : label} (${source})`,
                    iconType,
                    entity,
                    ...(e.style ? {style: {...e.style}} : {}),
                    ...(options.letterCodes ? {letterCodes: true} : {}),
                },
            });
    });
    if (errors.length) throw new Error(`registerIcons: ${errors.join('\n')}`);
    const ids: number[] = [];
    for (const {key, record} of pending) {
        const id = nextId++;
        ids.push(id);
        const list = icons.get(key) ?? [];
        list.push({...record, id});
        icons.set(key, list);
    }
    changed();
    return () => {
        let removed = false;
        for (const [key, list] of icons) {
            const kept = list.filter((r) => !ids.includes(r.id));
            if (kept.length === list.length) continue;
            removed = true;
            if (kept.length) icons.set(key, kept);
            else icons.delete(key);
        }
        if (removed) changed();
    };
}

/** The host's drawing for a part key in a drawing set, if one is registered. */
export function hostIcon(standard: ExtensionStandard, key: string): IconRecord | undefined {
    if (!icons.size) return undefined;
    const list = icons.get(`${standard}|${key}`);
    return list?.[list.length - 1];
}

/**
 * The entities hosts have registered with a name or a code the standard lacks, latest first, once each
 * (by symbol set and code): what a picker lists beside the catalog.
 */
export function registeredEntities(): readonly Entity[] {
    const seen = new Map<string, Entity>();
    for (const list of icons.values()) {
        const e = list[list.length - 1].entity;
        if (e) seen.set(`${e.symbolSet}${e.code}`, e);
    }
    return [...seen.values()];
}

/** A host's entity by symbol set and code, if one is registered. */
export function registeredEntity(symbolSet: string, code: string): Entity | undefined {
    for (const s of ['2525E', '2525D'] as const) {
        const e = hostIcon(s, `${symbolSet}${code}`)?.entity;
        if (e) return e;
    }
    return undefined;
}

/**
 * A placement figure of the host's: rows of Table VI fields to the left and right of the frame and over
 * it, for the frame shapes (Table A-LX) and codes it names. Sides it leaves out keep the standard's.
 */
export interface LayoutRegistration {
    /** Named in `RenderedSymbol.extensions`. Default `layout`. */
    readonly name?: string;
    /** Frame shapes it applies to (Table A-LX: `0`-`9`, `A`). Default every one. */
    readonly frameShapes?: readonly string[];
    /** Further narrows the codes it applies to. */
    readonly accepts?: (sidc: NumericSidc) => boolean;
    /** Rows left of the frame, top to bottom, right-aligned against it. */
    readonly left?: readonly Row[];
    /** Rows right of the frame, left-aligned. */
    readonly right?: readonly Row[];
    /** Text over the frame (air and space write C there). */
    readonly top?: Row;
}

/** Fields a host layout may place: Table VI's text fields, but AA (inside the frame) and AO (the engagement bar), which have their own places. */
const COLUMN_FIELDS = Object.keys(MAX_LENGTH).filter((f) => f !== 'AA' && f !== 'AO');

/**
 * Registers a placement figure for framed symbols (set 25's points keep their Appendix L templates).
 * The latest registration that applies wins; `amplifierFields` and the problems follow it, so an editor
 * offers what is drawn. Returns the function that undoes it.
 */
export function registerLayout(layout: LayoutRegistration): () => void {
    const errors: string[] = [];
    for (const shape of layout.frameShapes ?? []) if (!(shape in LAYOUTS)) errors.push(`frame shape "${shape}" is not one of ${Object.keys(LAYOUTS).join(', ')}`);
    const rows = [...(layout.left ?? []), ...(layout.right ?? []), ...(layout.top ? [layout.top] : [])];
    if (!layout.left && !layout.right && !layout.top) errors.push('give left, right or top');
    const seen = new Set<string>();
    for (const row of rows) {
        if (!Array.isArray(row)) {
            errors.push('each row is a list of field letters');
            continue;
        }
        for (const f of row) {
            if (!COLUMN_FIELDS.includes(f)) errors.push(`${String(f)} is not a Table VI text field a layout can place (${COLUMN_FIELDS.join(', ')})`);
            else if (seen.has(f)) errors.push(`${f} is placed twice`);
            seen.add(f);
        }
    }
    if (layout.accepts !== undefined && typeof layout.accepts !== 'function') errors.push('accepts must be a function');
    if (errors.length) throw new Error(`registerLayout: ${errors.join('; ')}`);
    const id = nextId++;
    layouts.push({id, name: layout.name ?? 'layout', layout});
    changed();
    return () => {
        const i = layouts.findIndex((l) => l.id === id);
        if (i >= 0) {
            layouts.splice(i, 1);
            changed();
        }
    };
}

/** The host layout for a framed symbol, merged over the standard's, and its name; undefined when none applies. */
export function hostLayout(sidc: NumericSidc, shape: string, standard: Layout): {layout: Layout; name: string} | undefined {
    for (let i = layouts.length - 1; i >= 0; i--) {
        const {layout: l, name} = layouts[i];
        if (l.frameShapes && !l.frameShapes.includes(shape)) continue;
        if (l.accepts && !l.accepts(sidc)) continue;
        return {layout: {left: l.left ?? standard.left, right: l.right ?? standard.right, top: l.top ?? standard.top, land: standard.land}, name};
    }
    return undefined;
}

/** What a decorator is told about the symbol it draws on. Boxes are [x, y, width, height] in the parts' frame. */
export interface DecoratorContext {
    readonly sidc: NumericSidc;
    readonly options: SymbolOptions;
    /** The bounding octagon. */
    readonly octagon: Box;
    /** The frame, when one is drawn. */
    readonly frame?: Box;
    /** The main icon, when one is drawn. */
    readonly icon?: Box;
    /** Everything drawn so far: frame, icon, marks and amplifiers. */
    readonly drawn: Box;
    /** The point placed on the map: the octagon's center, or a headquarters staff's foot. */
    readonly anchor: {readonly x: number; readonly y: number};
    /** The colors this symbol is drawn in. */
    readonly colors: {readonly fill: string; readonly frame: string; readonly icon: string};
    /** Parts' units per output pixel, for a line or a gap of a set width in pixels. */
    readonly unitsPerPixel: number;
}

/** Marks a host draws on every symbol it accepts, in the parts' frame: a readiness dot, a highlight ring, a band. */
export interface Decorator {
    /** Named in `RenderedSymbol.extensions` and in a problem when it fails. */
    readonly name: string;
    /** Which codes it draws on. Default every one. */
    readonly accepts?: (sidc: NumericSidc) => boolean;
    /** Drawn under the frame instead of over everything. */
    readonly below?: boolean;
    /** SVG elements (as for `registerIcons`), with the box they draw in, or nothing. Measured when no box is given. */
    draw(context: DecoratorContext): string | {readonly svg: string; readonly box?: Box} | null | undefined;
}

/** Registers a decorator, drawn after those registered before it. Returns the function that undoes it. */
export function registerDecorator(decorator: Decorator): () => void {
    if (!decorator || typeof decorator.draw !== 'function' || typeof decorator.name !== 'string' || !decorator.name) throw new Error('registerDecorator: a decorator needs a name and a draw function');
    const id = nextId++;
    decoratorList.push({id, decorator});
    changed();
    return () => {
        const i = decoratorList.findIndex((d) => d.id === id);
        if (i >= 0) {
            decoratorList.splice(i, 1);
            changed();
        }
    };
}

/** The registered decorators, in drawing order. */
export function decorators(): readonly Decorator[] {
    return decoratorList.map((d) => d.decorator);
}

/** A decorator's output as a layer, or why it cannot be drawn. */
export function decoration(output: ReturnType<Decorator['draw']>): {svg: string; box: Box} | string | undefined {
    if (output === null || output === undefined || output === '') return undefined;
    const svg = typeof output === 'string' ? output : output.svg;
    if (typeof svg !== 'string') return 'it returned no SVG';
    const issues = svgIssues(svg);
    if (issues.length) return issues.join('; ');
    const box = (typeof output === 'object' && output.box) || svgBounds(svg);
    if (!box) return undefined;
    return {svg: normalizeColors(normalizeMarkup(svg)), box};
}

/** Removes every registration (for tests). */
export function clearExtensions(): void {
    icons.clear();
    layouts.length = 0;
    decoratorList.length = 0;
    changed();
}
