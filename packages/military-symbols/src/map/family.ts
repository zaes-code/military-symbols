/**
 * Military symbols as a family on the symbology engine: how a symbol is saved, the store, and what it
 * paints. A saved symbol is a GeoJSON Point whose `properties.military` holds its SIDC as `name`, its
 * amplifiers and its size; the painter draws it with `renderSymbol`, turned once into an engine glyph
 * and placed at any zoom.
 */
import {
    GLYPH_PX,
    POINT_SIZES,
    SymbolCollection,
    drawnPoints,
    fromMercator,
    isPointSize,
    paintGlyph,
    pointZoomFactor,
    toMercator,
    type CollectionSchema,
    type GlyphDef,
    type Paint,
    type PaintContext,
    type PointSize,
    type ProjectedPosition,
    type SymbolFeature,
    type SymbolPainter,
} from '@zaes/symbology-engine';
import {parseSidc} from '@zaes/sidc';
import {getEntity} from '@zaes/sidc/catalog';
import {MAP_AMPLIFIERS, type Amplifiers, type PairingLine} from '../amplifiers.js';
import {extensionsVersion, registeredEntity} from '../extensions.js';
import {renderSymbol, type LetterStandard, type SymbolOptions} from '../render.js';
import {cleanAreaOfUncertainty, cleanPairingLine, cleanTrailer, dynamicAmplifierPaints} from './dynamic.js';
import {svgToGlyph} from './svgToGlyph.js';

/** What a saved military symbol carries, under `properties.military`. */
export interface MilitaryProperties {
    /** The symbol's SIDC: a 2525D or 2525E code. */
    name: string;
    /** Its amplifiers, by Table VI field letter. */
    amplifiers?: Amplifiers;
    /** Small, medium or large: x0.75, x1, x1.5 of the configured size. */
    size?: PointSize;
    /** Direction of movement (amplifier Q), degrees clockwise from north; drawn as Q's arrow. */
    direction?: number;
    /**
     * For a 15-character letter code: the standard it is read as (2525C, 2525B, APP-6B), kept with the
     * symbol so it draws the same whatever the map's display options say. Default the display options'.
     */
    letterStandard?: LetterStandard;
}

export type MilitaryFeature = SymbolFeature<'military', MilitaryProperties>;

export interface MilitaryConfig {
    /** The bounding octagon's height in CSS pixels at medium size. */
    symbolPx: number;
    /** Display options every symbol is drawn with (color mode, frame, fill, ...). */
    display: Omit<SymbolOptions, 'size' | 'amplifiers'>;
    /** Show amplifiers. */
    amplifiers: boolean;
    /** The halo behind text, for reading it on a map. */
    halo: string;
    /** Symbols shrink when the map is zoomed out past this scale (1:N); 0 never. */
    fullSizeScale: number;
}

const DEFAULTS: MilitaryConfig = {symbolPx: 40, display: {}, amplifiers: true, halo: 'rgba(255, 255, 255, 0.9)', fullSizeScale: 0};
let config: MilitaryConfig = {...DEFAULTS};
const glyphs = new Map<string, GlyphDef>();
/**
 * At most this many glyphs are kept: tracks whose direction or text keeps changing draw a new glyph for
 * each value, and the oldest are dropped first (a Map keeps insertion order).
 */
const MAX_GLYPHS = 4000;
function remember<T>(cache: Map<string, T>, key: string, value: T): void {
    if (cache.size >= MAX_GLYPHS) cache.delete(cache.keys().next().value as string);
    cache.set(key, value);
}
/** The registrations the cached glyphs were drawn with: a change redraws them. */
let drawnWith = -1;
function freshCache(): void {
    if (drawnWith === extensionsVersion()) return;
    drawnWith = extensionsVersion();
    glyphs.clear();
    boxes.clear();
}

/** Changes how every military symbol draws. Unknown keys are ignored; the glyph cache is cleared. */
export function configureMilitarySymbols(patch: Partial<MilitaryConfig>): void {
    const next = {...config};
    if (typeof patch.symbolPx === 'number' && patch.symbolPx >= 8 && patch.symbolPx <= 200) next.symbolPx = patch.symbolPx;
    if (patch.display && typeof patch.display === 'object') next.display = {...patch.display};
    if (typeof patch.amplifiers === 'boolean') next.amplifiers = patch.amplifiers;
    if (typeof patch.halo === 'string') next.halo = patch.halo;
    if (typeof patch.fullSizeScale === 'number' && patch.fullSizeScale >= 0) next.fullSizeScale = patch.fullSizeScale;
    config = next;
    glyphs.clear();
    boxes.clear();
}

export function getMilitaryConfig(): Readonly<MilitaryConfig> {
    return config;
}

/**
 * A SIDC this family can draw: a well-formed 2525D/E code whose entity is a frame, an icon or a single
 * point, or a 2525C letter code that `renderSymbol` draws (once `use2525C()` has loaded them).
 */
export function isMilitarySidc(name: unknown): name is string {
    if (typeof name !== 'string') return false;
    const parsed = parseSidc(name);
    if (!parsed.ok) return false;
    // A letter code: a known coding scheme, and something drawn (not the invalid symbol 5.3.5 draws for a
    // code with no translation).
    // (A symbol keeps the letter standard it was placed as: one any letter standard draws is drawable.)
    // (Drawing it to find out costs up to three renders: the answer is remembered.)
    if (parsed.sidc.kind === 'letter') return !parsed.problems.some((p) => p.position === 1) && remembered(name, () => LETTER_STANDARDS.some((letterStandard) => !renderSymbol(name, {letterStandard}).invalid));
    // METOC (45, 46) is its own library's, and 47 draws nothing.
    if (['45', '46', '47'].includes(parsed.sidc.symbolSet)) return false;
    const e = getEntity(parsed.sidc.symbolSet, parsed.sidc.entityCode, parsed.sidc.standard) ?? registeredEntity(parsed.sidc.symbolSet, parsed.sidc.entityCode);
    if (e) return e.kind === 'icon' || e.kind === 'point' || e.kind === 'frame';
    // Not in 2525E's catalog: a 2525D code (versions 10 and 11) that only 2525D defines (its signals
    // intelligence sets 51-54...) is drawable when 2525D's drawings draw it without a problem.
    if (parsed.sidc.version !== '10' && parsed.sidc.version !== '11') return false;
    return remembered(name, () => {
        const r = renderSymbol(name);
        return r.width > 0 && !r.invalid && r.problems.length === 0;
    });
}

/** Whether a code that has to be drawn to be known is drawable, kept until a registration changes. */
function remembered(name: string, draw: () => boolean): boolean {
    if (drawable.version !== extensionsVersion()) drawable = {version: extensionsVersion(), known: new Map()};
    let known = drawable.known.get(name);
    if (known === undefined) {
        known = draw();
        if (drawable.known.size >= MAX_GLYPHS) drawable.known.clear();
        drawable.known.set(name, known);
    }
    return known;
}

const LETTER_STANDARDS: readonly LetterStandard[] = ['2525C', '2525B', 'APP-6B'];
let drawable: {version: number; known: Map<string, boolean>} = {version: -1, known: new Map()};

/** The options a symbol draws with: the display options, and the letter standard it keeps. */
const drawOptions = (props: MilitaryProperties): Omit<SymbolOptions, 'size' | 'amplifiers'> => (props.letterStandard ? {...config.display, letterStandard: props.letterStandard} : config.display);

/** A symbol's name for people: its entity's path in the catalog, or the code. */
export function militaryDisplayName(name: string): string {
    const parsed = parseSidc(name);
    if (!parsed.ok || parsed.sidc.kind !== 'numeric') return name;
    const e = registeredEntity(parsed.sidc.symbolSet, parsed.sidc.entityCode) ?? getEntity(parsed.sidc.symbolSet, parsed.sidc.entityCode, parsed.sidc.standard);
    return e?.path.join(' › ') ?? name;
}

/** A finite number, or a string that is one ("45"); otherwise undefined. */
function toNumber(v: unknown): number | undefined {
    const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
    return Number.isFinite(n) ? n : undefined;
}

function cleanProps(raw: MilitaryProperties): MilitaryProperties {
    const out: MilitaryProperties = {name: raw.name};
    if (raw.amplifiers && typeof raw.amplifiers === 'object') {
        const a: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(raw.amplifiers)) {
            if (k === 'Q') {
                // A direction saved as text ("45") is read as the number it is; anything else is dropped.
                const q = toNumber(v);
                if (q !== undefined) a[k] = q;
            } else if (k === 'AJ') {
                const aj = v && typeof v === 'object' ? (v as {direction?: unknown; length?: unknown}) : undefined;
                const direction = toNumber(aj?.direction);
                const length = toNumber(aj?.length);
                if (direction !== undefined && length !== undefined && length > 0) a[k] = {direction, length};
            } else if (typeof v === 'string' && v.trim() !== '') a[k] = v;
            else if (k === 'AH') a[k] = cleanAreaOfUncertainty(v);
            else if (k === 'AI') a[k] = cleanTrailer(v);
            else if (k === 'AK') a[k] = cleanPairingLine(v);
            if (a[k] === undefined) delete a[k];
        }
        if (Object.keys(a).length) out.amplifiers = a as Amplifiers;
    }
    if (isPointSize(raw.size)) out.size = raw.size;
    if (typeof raw.direction === 'number' && isFinite(raw.direction)) out.direction = ((raw.direction % 360) + 360) % 360;
    if (LETTER_STANDARDS.includes(raw.letterStandard as LetterStandard)) out.letterStandard = raw.letterStandard;
    return out;
}

export const MILITARY_SCHEMA: CollectionSchema<'military', MilitaryProperties> = {
    key: 'military',
    idPrefix: 'mil',
    label: 'military symbol',
    isName: isMilitarySidc,
    geometryOf: () => 'point',
    displayName: militaryDisplayName,
    clean: cleanProps,
};

/**
 * The collection holding each symbol: a linked pairing line (AK `target`) ends on a symbol of its own
 * collection. The painter is shared by every map, so it finds a line's collection here; two maps that open
 * the same file (the same ids) each end their lines on their own symbols.
 */
const owners = new WeakMap<object, MilitaryCollection>();

/**
 * Military symbols, kept as the engine's collection keeps any family, and with their links: a pairing
 * line (AK) whose `target` names another symbol here has its `to` kept on that symbol whenever either
 * changes, including in undo and redo, which restore whole snapshots. A line whose target is removed
 * keeps its last position and loses the link; a line may not pair a symbol with itself. Loading a file
 * whose ids are taken renames them, and links follow the new ids.
 */
export class MilitaryCollection extends SymbolCollection<'military', MilitaryProperties> {
    private syncing = false;
    /** Which symbols' pairing lines end on a symbol, by its id: a move touches its own links, never the whole collection. */
    private readonly linkedFrom = new Map<string, Set<string>>();
    /** Each linked line's target, by the id of the symbol that draws it. */
    private readonly linkOf = new Map<string, string>();

    constructor() {
        super(MILITARY_SCHEMA);
        this.subscribe((change) => {
            if (change.type === 'reset') {
                this.linkedFrom.clear();
                this.linkOf.clear();
                for (const f of this.list()) {
                    this.hold(f);
                    this.index(String(f.id));
                }
                this.syncAll();
            } else if (change.type === 'remove') {
                this.index(change.id);
                // A symbol replaced in place (removed, then added with the same id) keeps its links: wait
                // until the current task has run before cutting them.
                queueMicrotask(() => {
                    if (!this.has(change.id)) this.unlink(change.id);
                });
            } else {
                // One symbol, or many changed together (`ids`).
                for (const id of 'ids' in change ? (change as {ids: readonly string[]}).ids : [change.id]) {
                    const f = this.get(id);
                    if (f) this.hold(f);
                    this.index(id);
                    this.syncFrom(id);
                }
            }
        });
    }

    /** Records the collection of a symbol that draws a linked pairing line: only those look one up. */
    private hold(f: MilitaryFeature): void {
        if (f.properties.military.amplifiers?.AK?.target) owners.set(f, this);
    }

    /** Records (or forgets) the target of `id`'s pairing line, as it stands now. */
    private index(id: string): void {
        const before = this.linkOf.get(id);
        const now = this.get(id)?.properties.military.amplifiers?.AK?.target;
        if (before === now) return;
        if (before !== undefined) {
            const from = this.linkedFrom.get(before);
            from?.delete(id);
            if (from && !from.size) this.linkedFrom.delete(before);
            this.linkOf.delete(id);
        }
        if (now !== undefined) {
            this.linkOf.set(id, now);
            let from = this.linkedFrom.get(now);
            if (!from) this.linkedFrom.set(now, (from = new Set()));
            from.add(id);
        }
    }

    /** Lines that end on `id`, updated to where it stands; and `id`'s own line, if it is linked. */
    private syncFrom(id: string): void {
        // Most symbols have no pairing line and none ends on them: nothing to do.
        if (this.syncing || (!this.linkOf.has(id) && !this.linkedFrom.has(id))) return;
        this.syncing = true;
        try {
            const moved = this.get(id);
            const ak = moved?.properties.military.amplifiers?.AK;
            if (ak?.target === id) this.setLink(id, {...ak, target: undefined});
            else if (ak?.target) {
                const other = this.get(ak.target);
                const there = other ? drawnPoints(other)[0] : undefined;
                if (there) this.setLink(id, {...ak, to: [there[0], there[1]]});
            }
            const at = moved ? drawnPoints(moved)[0] : undefined;
            if (at)
                for (const source of [...(this.linkedFrom.get(id) ?? [])]) {
                    const line = this.get(source)?.properties.military.amplifiers?.AK;
                    if (line?.target === id && source !== id) this.setLink(source, {...line, to: [at[0], at[1]]});
                }
        } finally {
            this.syncing = false;
        }
    }

    private syncAll(): void {
        for (const id of [...this.linkOf.keys()]) this.syncFrom(id);
    }

    /** Lines that ended on a removed symbol keep their last position, unlinked. */
    private unlink(id: string): void {
        for (const source of [...(this.linkedFrom.get(id) ?? [])]) {
            const ak = this.get(source)?.properties.military.amplifiers?.AK;
            if (ak?.target === id) this.setLink(source, {...ak, target: undefined});
        }
    }

    /** Writes a pairing line, only when it changes (so syncing settles). */
    private setLink(id: string, ak: PairingLine & {target?: string}): void {
        const f = this.get(id);
        if (!f) return;
        const amplifiers = f.properties.military.amplifiers ?? {};
        const clean = cleanPairingLine(ak);
        if (JSON.stringify(clean) === JSON.stringify(amplifiers.AK)) return;
        const wasSyncing = this.syncing;
        this.syncing = true;
        try {
            this.setProperties(id, {amplifiers: {...amplifiers, AK: clean}});
        } finally {
            this.syncing = wasSyncing;
        }
        this.index(id);
    }

    /** As the engine loads, and links to ids the load renamed follow them. */
    override load(input: unknown, options: {replace?: boolean} = {}): {loaded: string[]; skipped: {index: number; reason: string}[]} {
        const isCollection = !!input && typeof input === 'object' && (input as {type?: string}).type === 'FeatureCollection';
        const raw: unknown[] = isCollection ? (input as {features: unknown[]}).features : Array.isArray(input) ? input : [input];
        const result = super.load(input, options);
        const skipped = new Set(result.skipped.map((s) => s.index));
        const renamed = new Map<string, string>();
        let next = 0;
        raw.forEach((f, index) => {
            if (skipped.has(index)) return;
            const given = (f as {id?: unknown})?.id;
            const id = result.loaded[next++];
            if (given !== undefined && String(given) !== id) renamed.set(String(given), id);
        });
        if (renamed.size) {
            for (const id of result.loaded) {
                const ak = this.get(id)?.properties.military.amplifiers?.AK;
                if (ak?.target && renamed.has(ak.target)) this.setLink(id, {...ak, target: renamed.get(ak.target)});
            }
            this.syncAll();
        }
        return result;
    }
}

/**
 * Where a linked pairing line ends: its target's frame center (a headquarters' frame stands above its
 * location), projected, at the given resolution; undefined when the line's collection does not hold it.
 */
function pairedEnd(source: MilitaryFeature, ak: PairingLine | undefined, resolution: number): ProjectedPosition | undefined {
    const target = ak?.target ? owners.get(source)?.get(ak.target) : undefined;
    const props = target?.properties?.military;
    const at = target ? anchorOf(target) : undefined;
    if (!props || !at || !isMilitarySidc(props.name)) return undefined;
    const c = militaryBox(props).center;
    const k = militaryScale(props, resolution) * resolution;
    return [at[0] + c.x * k, at[1] - c.y * k];
}

/**
 * The amplifiers the symbol's picture draws: the text and graphic ones when amplifiers are shown, Q
 * always (the saved direction draws even with them off); never those measured on the map (AH, AI, AK),
 * which the painter's underlay draws.
 */
function pictured(props: MilitaryProperties): Amplifiers | undefined {
    let shown: Record<string, unknown> | undefined = config.amplifiers && props.amplifiers ? {...props.amplifiers} : undefined;
    if (shown) for (const k of MAP_AMPLIFIERS) delete shown[k];
    if (props.direction !== undefined) shown = {...(shown ?? {}), Q: props.direction};
    return shown && Object.keys(shown).length ? (shown as Amplifiers) : undefined;
}

/** The glyph a symbol draws as, at the configured size, cached by everything that changes it. */
export function militaryGlyph(props: MilitaryProperties): GlyphDef {
    freshCache();
    const amplifiers = pictured(props);
    const key = JSON.stringify([props.name, amplifiers ?? null, props.letterStandard ?? null]);
    let glyph = glyphs.get(key);
    if (!glyph) {
        const rendered = renderSymbol(props.name, {...drawOptions(props), size: config.symbolPx, amplifiers});
        glyph = svgToGlyph(rendered, GLYPH_PX);
        remember(glyphs, key, glyph);
        remember(boxes, key, {
            x: -rendered.anchor.x,
            y: -rendered.anchor.y,
            width: rendered.width,
            height: rendered.height,
            center: {x: rendered.octagon.x + rendered.octagon.width / 2 - rendered.anchor.x, y: rendered.octagon.y + rendered.octagon.height / 2 - rendered.anchor.y},
        });
    }
    return glyph;
}

/**
 * Everything a symbol draws, in CSS pixels round its anchor at medium size: frame, icon, headquarters
 * staff, echelon and amplifiers. A headquarters' anchor is its staff's foot, below the frame.
 */
const boxes = new Map<string, {x: number; y: number; width: number; height: number; center: {x: number; y: number}}>();
function militaryBox(props: MilitaryProperties): {x: number; y: number; width: number; height: number; center: {x: number; y: number}} {
    militaryGlyph(props);
    return boxes.get(JSON.stringify([props.name, pictured(props) ?? null, props.letterStandard ?? null]))!;
}

/** How much bigger than medium a symbol draws: its size, and the map's zoom shrink. */
export function militaryScale(props: MilitaryProperties, resolution?: number): number {
    const size = POINT_SIZES[props.size ?? 'medium'];
    const zoom = resolution !== undefined && config.fullSizeScale > 0 ? pointZoomFactor(resolution, config.fullSizeScale, 0.5) : 1;
    return size * zoom;
}

const anchorOf = (feature: MilitaryFeature): ProjectedPosition | undefined => {
    const p = drawnPoints(feature)[0];
    return p ? toMercator(p) : undefined;
};

export const MILITARY_PAINTER: SymbolPainter<MilitaryFeature> = {
    paint(feature: MilitaryFeature, context: PaintContext): Paint[] {
        const props = feature.properties?.military;
        const at = anchorOf(feature);
        if (!props || !at || !isMilitarySidc(props.name)) return [];
        return paintGlyph(militaryGlyph(props), {
            at,
            resolution: context.resolution,
            main: '#000000',
            scale: militaryScale(props, context.resolution),
            colors: {resolve: (c) => c, halo: config.halo},
        });
    },
    outline(feature: MilitaryFeature): ProjectedPosition[] {
        const at = anchorOf(feature);
        return at ? [at] : [];
    },
    // Any part of the symbol picks it: the editor tests the whole drawn box, not a circle round the anchor.
    pickBox(feature: MilitaryFeature, resolution: number) {
        const props = feature.properties?.military;
        if (!props || !isMilitarySidc(props.name)) return null;
        const b = militaryBox(props);
        const k = militaryScale(props, resolution);
        return {x: b.x * k, y: b.y * k, width: b.width * k, height: b.height * k};
    },
    // The amplifiers measured on the map (5.3.7.13): drawn whether amplifiers are shown or not, as the
    // track's own geometry, under the symbol however it is drawn.
    underlay(feature: MilitaryFeature, context: PaintContext): Paint[] {
        const props = feature.properties?.military;
        const a = props?.amplifiers;
        const at = anchorOf(feature);
        if (!props || !a || !at || !(a.AH || a.AI || a.AK) || !isMilitarySidc(props.name)) return [];
        // The frame's center, for the pairing line: above the location for a headquarters.
        const c = militaryBox(props).center;
        const k = militaryScale(props, context.resolution) * context.resolution;
        return dynamicAmplifierPaints(a, at, [at[0] + c.x * k, at[1] - c.y * k], fromMercator(at)[1], pairedEnd(feature, a.AK, context.resolution));
    },
};

/** A saved symbol's location, for the renderers that draw point symbols as images. */
export const militaryPointOf = (f: MilitaryFeature): readonly number[] | null => (f.geometry.type === 'Point' ? f.geometry.coordinates : null);

/**
 * What a symbol's picture depends on, for the renderers' image caches: its properties less the amplifiers
 * measured on the map (drawn as marks under it), the display configuration and the registrations.
 */
export function militaryImageKey(f: MilitaryFeature): string {
    // Exactly what the picture draws (`pictured`: no text when amplifiers are hidden, the direction as Q),
    // so symbols that look alike share one image.
    const props = f.properties.military;
    return JSON.stringify([props.name, pictured(props) ?? null, props.size ?? null, props.letterStandard ?? null, configKey(), extensionsVersion()]);
}

/** The configuration as a string, made once per configuration rather than once per symbol. */
let configString: {config: MilitaryConfig; key: string} | undefined;
function configKey(): string {
    if (configString?.config !== config) configString = {config, key: JSON.stringify(config)};
    return configString.key;
}

/** A saved symbol as a picture, for map libraries that place images (Leaflet, ArcGIS). */
export interface MilitaryImage {
    readonly svg: string;
    /** The SVG as a `data:` URL. */
    readonly url: string;
    /** In CSS pixels, at the configured size times the symbol's own size. */
    readonly width: number;
    readonly height: number;
    /** The pixel, from the top left, that sits on the symbol's position. */
    readonly anchor: {readonly x: number; readonly y: number};
    readonly problems: readonly string[];
}

/**
 * A saved symbol drawn as the map renderers draw it (`configureMilitarySymbols`' size, display options
 * and amplifier setting, its own size and direction), as an image; undefined for a code this family
 * does not draw. The amplifiers measured on the ground are not in it: see `militaryGroundLines`.
 */
export function militaryImage(props: MilitaryProperties): MilitaryImage | undefined {
    if (!props || !isMilitarySidc(props.name)) return undefined;
    const p = cleanProps(props);
    // Text outside the frame has the configured halo, as on OpenLayers and MapLibre (3 px), unless the
    // display options give one of their own.
    const display = drawOptions(p);
    const halo = display.textHalo === undefined ? {textHalo: 3, textHaloColor: config.halo} : {};
    const r = renderSymbol(p.name, {...display, ...halo, size: config.symbolPx * POINT_SIZES[p.size ?? 'medium'], amplifiers: pictured(p)});
    if (!r.svg || !r.width) return undefined;
    return {svg: r.svg, url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(r.svg)}`, width: r.width, height: r.height, anchor: r.anchor, problems: r.problems};
}

/** One line of a symbol's ground amplifiers, in longitude and latitude. */
export interface MilitaryGroundLine {
    readonly coordinates: readonly (readonly [number, number])[];
    /** A ring (the ellipse, box or farthest-on circle): its last point is its first. */
    readonly closed: boolean;
    readonly color: string;
    readonly widthPx: number;
    /** Dash and gap lengths in pixels, for the dotted lines; none for a solid one. */
    readonly dashPx?: readonly number[];
}

/**
 * The amplifiers measured on the ground (AH area of uncertainty, AI dead reckoning trailer, AK pairing
 * line, 5.3.7.13) of a saved symbol at `at` ([longitude, latitude]), as lines in longitude and latitude
 * for map libraries that draw their own lines. The pairing line starts at the symbol's position.
 */
export function militaryGroundLines(props: MilitaryProperties, at: readonly [number, number]): MilitaryGroundLine[] {
    const a = props && cleanProps(props).amplifiers;
    if (!a || !(a.AH || a.AI || a.AK)) return [];
    const p = toMercator([at[0], at[1]]);
    const out: MilitaryGroundLine[] = [];
    for (const paint of dynamicAmplifierPaints(a, p, p, at[1])) {
        const g = paint.geometry;
        const line = g.type === 'LineString' ? g.coordinates : g.type === 'Polygon' ? g.coordinates[0] : undefined;
        if (!line || !paint.stroke) continue;
        const s = paint.stroke;
        out.push({
            coordinates: line.map((q) => fromMercator(q as ProjectedPosition) as [number, number]),
            closed: g.type === 'Polygon',
            color: s.color,
            widthPx: s.widthPx,
            ...(s.dashPx ? {dashPx: [...s.dashPx]} : {}),
        });
    }
    return out;
}
