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
    type PointLeader,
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
import {renderSymbolGroup} from '../group.js';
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
    /**
     * Units at one location (`name` {@link UNITS_AT_LOCATION}): the ids of the symbols in its bracket, top to
     * bottom (MIL-STD-2525E 5.3.13, APP-6(E) Figure 1-11). Each is a symbol of its own, at the bracket's location.
     */
    members?: string[];
}

/**
 * The name of a bracket of units at one location: a point whose `members` are the ids of the symbols in it,
 * drawn one above another in its bracket, the line from its middle ending at the location. The units stay
 * symbols of their own (selected, edited, saved alone); moving the bracket moves them, and moving one of them
 * takes it out. Made with {@link MilitaryCollection.groupAtLocation}.
 */
export const UNITS_AT_LOCATION = 'units-at-location';

/** The most units one bracket takes: past that a group is better split. */
const MAX_MEMBERS = 10;

const isGroupName = (name: unknown): boolean => name === UNITS_AT_LOCATION;

/** Counts changes to any bracket in any collection: remembered image keys made before one are made again. */
let groupsVersion = 0;

export type MilitaryFeature = SymbolFeature<'military', MilitaryProperties>;

export interface MilitaryConfig {
    /** The bounding octagon's height in CSS pixels at medium size. */
    symbolPx: number;
    /** Display options every symbol is drawn with (color mode, frame, fill, ...). */
    display: Omit<SymbolOptions, 'size' | 'amplifiers'>;
    /** Show amplifiers. */
    amplifiers: boolean;
    /** The halo behind text, for reading it on a map, unless the display options give `textHaloColor`. */
    halo: string;
    /**
     * Draw the units of a bracket ({@link UNITS_AT_LOCATION}) stacked in it, one above another (2525E 5.3.13).
     * `false` draws each unit alone at its location and no bracket; the groups are kept, so `true` stacks them
     * again. Default true.
     */
    stackUnits: boolean;
    /**
     * Where a pairing line (AK) to a unit drawn in a bracket ends. `'unit'` (the default): on that unit's frame,
     * as 2525E 5.3.7.13.4 says ("to the center of the frame or icon"), so the line shows which unit is paired.
     * `'location'`: on the bracket's location dot, the group's real position, which keeps the line clear of the
     * bracket. A display choice (2525E 5.3.13 leaves de-cluttering to the display); a unit on its own is the same
     * either way.
     */
    pairingToGroup: 'unit' | 'location';
    /**
     * Symbols shrink when the map is zoomed out past this scale (1:N): full size at 1:N and closer, then
     * the square root of how far out the map is (half size at four times N), never below half. 0 (the
     * default) never shrinks them. A scale closer than 1:5,000 is taken as 1:5,000: the maps draw each
     * symbol's picture at one meter a pixel (about 1:3,780), where it must be full size.
     */
    fullSizeScale: number;
}

const DEFAULTS: MilitaryConfig = {symbolPx: 40, display: {}, amplifiers: true, halo: 'rgba(255, 255, 255, 0.9)', fullSizeScale: 0, stackUnits: true, pairingToGroup: 'unit'};
let config: MilitaryConfig = {...DEFAULTS};
/**
 * The closest `fullSizeScale` taken. The maps paint each symbol's picture at one meter a pixel (map scale
 * 1:3,780) and scale it on the map; a full-size scale closer than that would shrink the picture as it is painted
 * and again on the map.
 */
const MIN_FULL_SIZE_SCALE = 5000;
const glyphs = new Map<string, GlyphDef>();
/**
 * At most this many glyphs are kept: tracks whose direction or text keeps changing draw a new glyph for
 * each value, and the least recently drawn are dropped first (a Map keeps insertion order; a glyph drawn
 * again moves to the end).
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
    layouts.clear();
    boxes.clear();
}

/** Changes how every military symbol draws. Unknown keys are ignored; the glyph cache is cleared. */
export function configureMilitarySymbols(patch: Partial<MilitaryConfig>): void {
    const next = {...config};
    if (typeof patch.symbolPx === 'number' && patch.symbolPx >= 8 && patch.symbolPx <= 200) next.symbolPx = patch.symbolPx;
    if (patch.display && typeof patch.display === 'object') next.display = {...patch.display};
    if (typeof patch.amplifiers === 'boolean') next.amplifiers = patch.amplifiers;
    if (typeof patch.halo === 'string') next.halo = patch.halo;
    if (typeof patch.stackUnits === 'boolean') next.stackUnits = patch.stackUnits;
    if (patch.pairingToGroup === 'unit' || patch.pairingToGroup === 'location') next.pairingToGroup = patch.pairingToGroup;
    if (typeof patch.fullSizeScale === 'number' && patch.fullSizeScale >= 0) next.fullSizeScale = patch.fullSizeScale > 0 ? Math.max(MIN_FULL_SIZE_SCALE, patch.fullSizeScale) : 0;
    config = next;
    glyphs.clear();
    layouts.clear();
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
    // Asked for every symbol on every paint and pointer move: the answer is kept until a registration changes.
    if (drawable.version !== extensionsVersion()) drawable = {version: extensionsVersion(), known: new Map(), checked: new Map()};
    let ok = drawable.checked.get(name);
    if (ok === undefined) {
        ok = checkMilitarySidc(name);
        if (drawable.checked.size >= MAX_GLYPHS) drawable.checked.clear();
        drawable.checked.set(name, ok);
    }
    return ok;
}

function checkMilitarySidc(name: string): boolean {
    const parsed = parseSidc(name);
    if (!parsed.ok) return false;
    // A letter code: a known coding scheme, and something drawn (not the invalid symbol 5.3.5 draws for a
    // code with no translation).
    // (A symbol keeps the letter standard it was placed as: one any letter standard draws is drawable.)
    // (Drawing it to find out costs up to three renders: the answer is remembered.)
    // A line, an area or a METOC code converts but draws nothing here (width 0): not this family's.
    if (parsed.sidc.kind === 'letter')
        return (
            !parsed.problems.some((p) => p.position === 1) &&
            remembered(name, () =>
                LETTER_STANDARDS.some((letterStandard) => {
                    const r = renderSymbol(name, {letterStandard});
                    return !r.invalid && r.width > 0;
                }),
            )
        );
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
    if (drawable.version !== extensionsVersion()) drawable = {version: extensionsVersion(), known: new Map(), checked: new Map()};
    let known = drawable.known.get(name);
    if (known === undefined) {
        known = draw();
        if (drawable.known.size >= MAX_GLYPHS) drawable.known.clear();
        drawable.known.set(name, known);
    }
    return known;
}

const LETTER_STANDARDS: readonly LetterStandard[] = ['2525C', '2525B', 'APP-6B'];
let drawable: {version: number; known: Map<string, boolean>; checked: Map<string, boolean>} = {version: -1, known: new Map(), checked: new Map()};

/** The options a symbol draws with: the display options, and the letter standard it keeps. */
const drawOptions = (props: MilitaryProperties): Omit<SymbolOptions, 'size' | 'amplifiers'> => (props.letterStandard ? {...config.display, letterStandard: props.letterStandard} : config.display);

/** A symbol's name for people: its entity's path in the catalog, or the code. */
export function militaryDisplayName(name: string): string {
    if (isGroupName(name)) return 'Units at one location';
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
    if (!raw || typeof raw !== 'object') throw new TypeError('a military symbol needs properties.military, with its code in `name`');
    const out: MilitaryProperties = {name: raw.name};
    const amplifiers = cleanAmplifiers(raw.amplifiers);
    if (amplifiers) out.amplifiers = amplifiers;
    if (isPointSize(raw.size)) out.size = raw.size;
    // A direction saved as text ("45") is read as the number it is, as Q is.
    const direction = toNumber(raw.direction);
    if (direction !== undefined) out.direction = ((direction % 360) + 360) % 360;
    if (LETTER_STANDARDS.includes(raw.letterStandard as LetterStandard)) out.letterStandard = raw.letterStandard;
    // A bracket keeps only its members: ids, each once.
    if (isGroupName(raw.name)) {
        const members = Array.isArray(raw.members) ? [...new Set(raw.members.filter((m): m is string => typeof m === 'string' && m !== ''))].slice(0, MAX_MEMBERS) : [];
        return {name: raw.name, members};
    }
    return out;
}

/** Saved amplifiers as drawn: text kept, numbers read, the measured ones checked; undefined when none is left. */
function cleanAmplifiers(raw: unknown): Amplifiers | undefined {
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        const a: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(raw)) {
            // Table VI's field letters only (an array's indexes are not fields).
            if (!/^[A-Z]{1,2}\d?$/.test(k)) continue;
            if (k === 'Q') {
                // A direction saved as text ("45") is read as the number it is; anything else is dropped.
                const q = toNumber(v);
                if (q !== undefined) a[k] = q;
            } else if (k === 'AJ') {
                const aj = v && typeof v === 'object' ? (v as {direction?: unknown; length?: unknown}) : undefined;
                const direction = toNumber(aj?.direction);
                const length = toNumber(aj?.length);
                if (direction !== undefined && length !== undefined && length > 0) a[k] = {direction, length};
            }
            // The measured ones before text: one saved as text ({AK: "pair"}) is not one, and once threw when painted.
            else if (k === 'AH') a[k] = cleanAreaOfUncertainty(v);
            else if (k === 'AI') a[k] = cleanTrailer(v);
            else if (k === 'AK') a[k] = cleanPairingLine(v);
            else if (typeof v === 'string' && v.trim() !== '') a[k] = v;
            if (a[k] === undefined) delete a[k];
        }
        if (Object.keys(a).length) return a as Amplifiers;
    }
    return undefined;
}

export const MILITARY_SCHEMA: CollectionSchema<'military', MilitaryProperties> = {
    key: 'military',
    idPrefix: 'mil',
    label: 'military symbol',
    isName: (name: string): name is string => isGroupName(name) || isMilitarySidc(name),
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
    /** The bracket each unit at one location is in, by the unit's id. */
    private readonly bracketOf = new Map<string, string>();
    /** Each bracket's units as last indexed, by the bracket's id. */
    private readonly unitsOf = new Map<string, readonly string[]>();
    /** Set while the collection writes its own group changes, which it does not react to again. */
    private grouping = false;
    /** The id `replace` is removing and adding again: its links and bracket are kept. */
    private replacing: string | undefined;

    constructor() {
        super(MILITARY_SCHEMA);
        this.subscribe((change) => {
            if (change.type === 'reset') {
                this.linkedFrom.clear();
                this.linkOf.clear();
                this.bracketOf.clear();
                this.unitsOf.clear();
                // Brackets first: holding a unit needs its bracket known.
                for (const f of this.list()) this.indexGroup(String(f.id));
                for (const f of this.list()) {
                    this.hold(f);
                    this.index(String(f.id));
                }
                this.syncAll();
                // A restored state may name units that are gone (a file, an undo step taken mid-change).
                for (const id of [...this.unitsOf.keys()]) this.tidyGroup(id);
                this.unlinkMissing();
            } else if (change.type === 'remove') {
                this.index(change.id);
                // A symbol replaced in place (`replace`) keeps its links and its place in a bracket.
                if (change.id === this.replacing) return;
                // Cut at once, so whatever the removal is saved as (an undo step taken right after it) is
                // the finished state: cut later, the saved state named the gone symbol, and restoring it
                // cut it again, so undo never brought it back.
                const bracket = this.bracketOf.get(change.id);
                const units = this.unitsOf.get(change.id);
                this.unlink(change.id);
                if (units) this.removeGroup(change.id, units);
                else if (bracket) this.leaveGroup(change.id, bracket);
            } else {
                // One symbol, or many changed together (`ids`).
                for (const id of 'ids' in change ? (change as {ids: readonly string[]}).ids : [change.id]) {
                    const f = this.get(id);
                    if (f) this.hold(f);
                    this.index(id, f);
                    this.syncFrom(id);
                    // Only a bracket, a unit in one, or a symbol that has just become a bracket has group work to do:
                    // a bracket elsewhere on the map once cost every moving symbol this check.
                    if (!this.grouping && (this.bracketOf.has(id) || this.unitsOf.has(id) || (f && isGroupName(f.properties.military.name)))) this.syncGroup(id);
                }
            }
        });
    }

    /**
     * Replaces a symbol in place (a new code, say): the same id, its pairing lines and its place in a
     * bracket kept. A plain remove and add cuts them, as for any removed symbol. Returns the id.
     */
    replace(id: string, feature: MilitaryFeature): string {
        if (!this.has(id)) return this.add(feature);
        this.replacing = id;
        try {
            this.remove(id);
            return this.add({...feature, id});
        } finally {
            this.replacing = undefined;
        }
    }

    /** The bracket a symbol is in, by its id: undefined for a symbol on its own. */
    groupOf(id: string): string | undefined {
        return this.bracketOf.get(id);
    }

    /**
     * Brackets symbols at one location (MIL-STD-2525E 5.3.13, APP-6(E) Figure 1-11): a new symbol
     * {@link UNITS_AT_LOCATION} at the first one's location, the others moved there, drawn one above another
     * in the order given. A symbol already in a bracket leaves it. Returns the bracket's id; undefined with fewer
     * than two symbols this collection holds.
     */
    groupAtLocation(ids: readonly string[], options: {id?: string} = {}): string | undefined {
        const units = [...new Set(ids)].filter((id) => this.has(id) && !isGroupName(this.get(id)!.properties.military.name)).slice(0, MAX_MEMBERS);
        if (units.length < 2) return undefined;
        const at = drawnPoints(this.get(units[0]!)!)[0]!;
        const was = this.grouping;
        this.grouping = true;
        try {
            for (const id of units) {
                const from = this.bracketOf.get(id);
                if (from) this.leaveGroup(id, from);
                this.setPoints(id, [[at[0], at[1]]]);
            }
            const bracket = this.add({type: 'Feature', ...(options.id ? {id: options.id} : {}), geometry: {type: 'Point', coordinates: [at[0], at[1]]}, properties: {military: {name: UNITS_AT_LOCATION, members: units}}});
            // Under its units, so they are picked over its ticks.
            this.move(bracket, 'back');
            this.indexGroup(bracket);
            this.touch(units);
            return bracket;
        } finally {
            this.grouping = was;
        }
    }

    /** Takes the bracket away and leaves its units at its location, each a symbol on its own. */
    ungroup(bracket: string): void {
        groupsVersion++;
        const units = this.unitsOf.get(bracket);
        if (!units) return;
        const was = this.grouping;
        this.grouping = true;
        try {
            this.unitsOf.delete(bracket);
            for (const id of units) this.bracketOf.delete(id);
            this.remove(bracket);
            this.touch(units);
        } finally {
            this.grouping = was;
        }
    }

    /**
     * Records a bracket's units (or forgets a symbol that is no longer one). `strict`, once a load has
     * finished: a bracket holds units, never a bracket, and a unit is in one bracket, the first to name it (a
     * file can say otherwise; the API never does). Not while a load runs: its brackets name units by ids the
     * load is still renaming.
     */
    private indexGroup(id: string, strict = false): void {
        groupsVersion++;
        const f = this.get(id);
        const before = this.unitsOf.get(id);
        if (before) for (const unit of before) if (this.bracketOf.get(unit) === id) this.bracketOf.delete(unit);
        const members = f && isGroupName(f.properties.military.name) ? (f.properties.military.members ?? []) : undefined;
        const now = strict
            ? members?.filter((u) => {
                  const member = this.get(u);
                  return !(member && isGroupName(member.properties.military.name)) && (this.bracketOf.get(u) ?? id) === id;
              })
            : members;
        if (now) {
            this.unitsOf.set(id, now);
            for (const unit of now) this.bracketOf.set(unit, id);
            if (f) owners.set(f, this);
        } else this.unitsOf.delete(id);
    }

    /**
     * After a symbol changes: a bracket that moved takes its units with it, and a unit that moved off its
     * bracket's location leaves it (dragged out). A bracket whose units changed has them drawn again.
     */
    private syncGroup(id: string): void {
        const f = this.get(id);
        if (!f) return;
        if (isGroupName(f.properties.military.name)) {
            const before = this.unitsOf.get(id) ?? [];
            this.indexGroup(id);
            const units = this.unitsOf.get(id) ?? [];
            const at = drawnPoints(f)[0];
            const was = this.grouping;
            this.grouping = true;
            try {
                for (const unit of units) {
                    const u = this.get(unit);
                    const p = u ? drawnPoints(u)[0] : undefined;
                    if (u && at && p && (p[0] !== at[0] || p[1] !== at[1])) this.setPoints(unit, [[at[0], at[1]]]);
                }
                if (JSON.stringify(before) !== JSON.stringify(units)) this.touch([...new Set([...before, ...units])].filter((u) => this.has(u)));
            } finally {
                this.grouping = was;
            }
            return;
        }
        const bracket = this.bracketOf.get(id);
        const b = bracket ? this.get(bracket) : undefined;
        if (!bracket || !b) return;
        const at = drawnPoints(b)[0];
        const p = drawnPoints(f)[0];
        if (at && p && (p[0] !== at[0] || p[1] !== at[1])) this.leaveGroup(id, bracket);
        // A unit's new look moves the others in the bracket: they are drawn again.
        else this.touch([bracket, ...(this.unitsOf.get(bracket) ?? []).filter((u) => u !== id)]);
    }

    /** Takes a unit out of its bracket; a bracket left with one unit goes, the unit staying where it is. */
    private leaveGroup(unit: string, bracket: string): void {
        groupsVersion++;
        const units = (this.unitsOf.get(bracket) ?? []).filter((u) => u !== unit);
        this.bracketOf.delete(unit);
        const was = this.grouping;
        this.grouping = true;
        try {
            if (units.filter((u) => this.has(u)).length < 2) {
                this.unitsOf.delete(bracket);
                for (const u of units) this.bracketOf.delete(u);
                if (this.has(bracket)) this.remove(bracket);
                this.touch(units.filter((u) => this.has(u)));
            } else {
                this.setProperties(bracket, {members: units});
                this.indexGroup(bracket);
                this.touch(units);
            }
            if (this.has(unit)) this.touch([unit]);
        } finally {
            this.grouping = was;
        }
    }

    /** A bracket removed takes its units with it: they are one group at one place. */
    private removeGroup(bracket: string, units: readonly string[]): void {
        groupsVersion++;
        this.unitsOf.delete(bracket);
        const was = this.grouping;
        this.grouping = true;
        try {
            for (const u of units) {
                if (this.bracketOf.get(u) === bracket) this.bracketOf.delete(u);
                if (this.has(u)) this.remove(u);
            }
        } finally {
            this.grouping = was;
        }
    }

    /** A bracket's units that are gone are dropped from it; one left with fewer than two goes. */
    private tidyGroup(bracket: string): void {
        const units = this.unitsOf.get(bracket) ?? [];
        const live = units.filter((u) => this.has(u));
        if (live.length === units.length && live.length >= 2) return;
        const gone = units.find((u) => !this.has(u));
        if (gone) this.leaveGroup(gone, bracket);
        else if (live.length < 2) this.leaveGroup(live[0] ?? '', bracket);
    }

    /** Sends symbols to the renderers again, unchanged: their place in a bracket moved. */
    private touch(ids: readonly string[]): void {
        const was = this.grouping;
        this.grouping = true;
        try {
            for (const id of ids) if (this.has(id)) this.setProperties(id, {});
        } finally {
            this.grouping = was;
        }
    }

    /** Records the collection of a symbol that draws a linked pairing line, or is in a bracket: only those look one up. */
    private hold(f: MilitaryFeature): void {
        const p = f.properties.military;
        if (p.amplifiers?.AK?.target || isGroupName(p.name) || this.bracketOf.has(String(f.id))) owners.set(f, this);
    }

    /** Records (or forgets) the target of `id`'s pairing line, as it stands now. */
    private index(id: string, f: MilitaryFeature | undefined = this.get(id)): void {
        const before = this.linkOf.get(id);
        const now = f?.properties.military.amplifiers?.AK?.target;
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
                const props = this.get(id)?.properties.military;
                const ak = props?.amplifiers?.AK;
                if (ak?.target && renamed.has(ak.target)) this.setLink(id, {...ak, target: renamed.get(ak.target)});
                if (props && isGroupName(props.name) && props.members?.some((m) => renamed.has(m))) this.setProperties(id, {members: props.members.map((m) => renamed.get(m) ?? m)});
            }
            this.syncAll();
        }
        // Brackets indexed again from the loaded state: while the load ran, a bracket whose units were being
        // renamed named units of another bracket.
        this.bracketOf.clear();
        this.unitsOf.clear();
        for (const f of this.list()) this.indexGroup(String(f.id), true);
        for (const f of this.list()) this.hold(f);
        for (const id of [...this.unitsOf.keys()]) {
            // A bracket's saved members as indexed (nested brackets and units named twice left out), and its
            // units on its location, where they are drawn from.
            const props = this.get(id)?.properties.military;
            const units = this.unitsOf.get(id) ?? [];
            if (props && JSON.stringify(props.members ?? []) !== JSON.stringify(units)) this.setProperties(id, {members: [...units]});
            this.tidyGroup(id);
            if (this.unitsOf.has(id)) this.syncGroup(id);
        }
        this.unlinkMissing();
        return result;
    }

    /** Pairing lines whose target is not here (a file's, a restored state's) lose the link: a symbol added later with that id is not theirs. */
    private unlinkMissing(): void {
        for (const [source, target] of [...this.linkOf]) {
            if (this.has(target)) continue;
            const ak = this.get(source)?.properties.military.amplifiers?.AK;
            if (ak?.target === target) this.setLink(source, {...ak, target: undefined});
        }
    }
}

/**
 * Where a linked pairing line ends: its target's frame center (a headquarters' frame stands above its
 * location), projected, at the given resolution; undefined when the line's collection does not hold it.
 * `lifted`: the symbols stand off the ground, so the line ends at the target's location.
 */
function pairedEnd(source: MilitaryFeature, ak: PairingLine | undefined, resolution: number, lifted = false): ProjectedPosition | undefined {
    const target = ak?.target ? owners.get(source)?.get(ak.target) : undefined;
    const props = target?.properties?.military;
    const at = target ? anchorOf(target) : undefined;
    if (!props || !at || !isMilitarySidc(props.name)) return undefined;
    if (lifted) return at;
    const c = militaryBox(props).center;
    // A target in a bracket is drawn in its place there, at the bracket's scale; or the line stops at the
    // bracket's location, when so configured.
    const slot = slotOf(target!);
    if (slot && config.pairingToGroup === 'location') return at;
    const k = (slot ? groupScale(resolution) : militaryScale(props, resolution)) * resolution;
    const s = slot ?? {x: 0, y: 0};
    return [at[0] + (s.x + c.x) * k, at[1] - (s.y + c.y) * k];
}

/**
 * The amplifiers the symbol's picture draws: the text and graphic ones when amplifiers are shown, Q
 * always (the saved direction draws even with them off); never those measured on the map (AH, AI, AK),
 * which the painter's underlay draws.
 */
function pictured(props: MilitaryProperties): Amplifiers | undefined {
    // Built without `delete`, which turns an object into a slow dictionary for every later read.
    const shown: Record<string, unknown> = {};
    let any = false;
    if (config.amplifiers && props.amplifiers)
        for (const [k, v] of Object.entries(props.amplifiers)) {
            if ((MAP_AMPLIFIERS as readonly string[]).includes(k)) continue;
            shown[k] = v;
            any = true;
        }
    if (props.direction !== undefined) {
        shown.Q = props.direction;
        any = true;
    }
    return any ? (shown as Amplifiers) : undefined;
}

/** The halo behind text on the map: the display options' `textHaloColor`, else the configured halo. */
const haloColor = (): string => config.display.textHaloColor ?? config.halo;

/** Each properties object's look key, kept while the configuration and registrations stay. */
const lookKeys = new WeakMap<MilitaryProperties, {config: MilitaryConfig; extensions: number; key: string}>();

/**
 * Everything a symbol's picture depends on, for the caches. Made once per properties object: a pointer
 * moving over a map asks every symbol's pick box, each through this key.
 */
const lookKey = (props: MilitaryProperties): string => {
    const known = lookKeys.get(props);
    if (known && known.config === config && known.extensions === extensionsVersion()) return known.key;
    const key = JSON.stringify([props.name, pictured(props) ?? null, props.letterStandard ?? null]);
    lookKeys.set(props, {config, extensions: extensionsVersion(), key});
    return key;
};

/** The glyph a symbol draws as, at the configured size, cached by everything that changes it. */
export function militaryGlyph(props: MilitaryProperties): GlyphDef {
    freshCache();
    const key = lookKey(props);
    let glyph = glyphs.get(key);
    if (glyph) {
        // Most recently used last, so the cache drops what has not been drawn for longest.
        glyphs.delete(key);
        glyphs.set(key, glyph);
    } else {
        const amplifiers = pictured(props);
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
    return boxes.get(lookKey(props))!;
}

// ── units at one location ─────────────────────────────────────────────────────────────────────────

/** A bracket's look, in CSS pixels at medium size round its location (y down). */
interface GroupLayout {
    readonly key: string;
    readonly glyph: GlyphDef;
    /** The bracket and its line, where the bracket is picked. */
    readonly pick: {x: number; y: number; width: number; height: number};
    /** Where each unit's anchor is drawn, by id. */
    readonly slots: ReadonlyMap<string, {x: number; y: number}>;
}

const layouts = new Map<string, GroupLayout>();

/** A bracket and its units scale with the map's zoom shrink alone: the units' own sizes are not the group's. */
const groupScale = (resolution: number): number => (config.fullSizeScale > 0 ? pointZoomFactor(resolution, config.fullSizeScale, 0.5) : 1);

/** Where a unit in a bracket is drawn, from its location, in CSS pixels at medium size; undefined for any other symbol. */
function slotOf(f: MilitaryFeature): {x: number; y: number} | undefined {
    if (!config.stackUnits) return undefined;
    const collection = owners.get(f);
    const group = collection?.groupOf(String(f.id));
    const bracket = group ? collection!.get(group) : undefined;
    return bracket ? groupLayoutOf(bracket)?.slots.get(String(f.id)) : undefined;
}

/**
 * A bracket's layout from its units as they are drawn now: the units one above another, their octagons'
 * centers on one line, the bracket on their left and its line, ending at the location, from its middle
 * (as `renderSymbolGroup` draws them).
 */
function groupLayoutOf(bracket: MilitaryFeature): GroupLayout | undefined {
    // Not stacking: the units stand alone and the bracket draws nothing.
    if (!config.stackUnits) return undefined;
    freshCache();
    const collection = owners.get(bracket);
    const ids = (bracket.properties.military.members ?? []).filter((id) => collection?.has(id));
    const units = ids.map((id) => ({id, props: collection!.get(id)!.properties.military})).filter((u) => isMilitarySidc(u.props.name));
    if (!units.length) return undefined;
    const key = JSON.stringify(units.map((u) => [u.id, lookKey(u.props)]));
    const known = layouts.get(key);
    if (known) return known;
    const size = config.symbolPx;
    const line = Math.max(1, size * 0.05);
    const stub = size * 0.4;
    const tick = size * 0.2;
    const gap = size * 0.12;
    const bracketX = stub + line / 2;
    const left = bracketX + gap;
    const boxes = units.map((u) => militaryBox(u.props));
    // The octagons' centers on one line: the unit reaching furthest left of its center sets it.
    const center = Math.max(...boxes.map((b) => b.center.x - b.x));
    const slots = new Map<string, {x: number; y: number}>();
    let y = line / 2 + gap / 2;
    units.forEach((u, i) => {
        const b = boxes[i]!;
        // The box's top left at (left + center - (cx - x), y); the anchor is -x, -y from it.
        slots.set(u.id, {x: left + center - b.center.x, y: y - b.y});
        y += b.height + gap;
    });
    const height = y - gap + gap / 2 + line / 2;
    const mid = height / 2;
    for (const [id, s] of slots) slots.set(id, {x: s.x, y: s.y - mid});
    const color = config.display.monochrome ?? (config.display.darkBackground && !config.display.unfilled ? '#FFFFFF' : '#000000');
    const t = line / 2;
    const r = (v: number) => Math.round(v * 100) / 100;
    const width = bracketX + tick + line;
    const svg =
        `<svg xmlns="http://www.w3.org/2000/svg" width="${r(width)}" height="${r(height)}" viewBox="0 0 ${r(width)} ${r(height)}">` +
        `<path d="M${r(bracketX + tick)} ${r(t)}H${r(bracketX)}V${r(height - t)}H${r(bracketX + tick)}M${r(bracketX)} ${r(mid)}H0" fill="none" stroke="${color}" stroke-width="${r(line)}" stroke-linejoin="miter" stroke-linecap="butt"/></svg>`;
    const glyph = svgToGlyph({svg, width, height, anchor: {x: 0, y: mid}, octagon: {x: 0, y: 0, width, height}, problems: [], fields: [], extensions: []}, GLYPH_PX);
    const layout: GroupLayout = {key, glyph, pick: {x: -2, y: -mid, width: bracketX + line + 4, height}, slots};
    if (layouts.size >= 500) layouts.delete(layouts.keys().next().value as string);
    layouts.set(key, layout);
    return layout;
}

/** How much bigger than medium a symbol draws: its size, and the map's zoom shrink. */
export function militaryScale(props: MilitaryProperties, resolution?: number): number {
    const size = POINT_SIZES[props.size ?? 'medium'];
    const zoom = resolution !== undefined && config.fullSizeScale > 0 ? pointZoomFactor(resolution, config.fullSizeScale, 0.5) : 1;
    return size * zoom;
}

/**
 * How much a symbol drawn as one image (MapLibre's and OpenLayers' point images) is scaled at a resolution:
 * the map's zoom shrink alone, since the image is drawn at its size.
 */
export function militaryImageScale(resolution: number): number {
    return config.fullSizeScale > 0 ? pointZoomFactor(resolution, config.fullSizeScale, 0.5) : 1;
}

const anchorOf = (feature: MilitaryFeature): ProjectedPosition | undefined => {
    const p = drawnPoints(feature)[0];
    return p ? toMercator(p) : undefined;
};

export const MILITARY_PAINTER: SymbolPainter<MilitaryFeature> = {
    paint(feature: MilitaryFeature, context: PaintContext): Paint[] {
        const props = feature.properties?.military;
        const at = anchorOf(feature);
        if (!props || !at) return [];
        const paint = (glyph: GlyphDef, where: ProjectedPosition, scale: number) =>
            paintGlyph(glyph, {at: where, resolution: context.resolution, main: '#000000', scale, colors: {resolve: (c) => c, halo: haloColor()}});
        if (isGroupName(props.name)) {
            const layout = groupLayoutOf(feature);
            return layout ? paint(layout.glyph, at, groupScale(context.resolution)) : [];
        }
        if (!isMilitarySidc(props.name)) return [];
        // A unit in a bracket is drawn in its place there, at the bracket's size.
        const slot = slotOf(feature);
        if (slot) {
            const k = groupScale(context.resolution);
            const m = k * context.resolution;
            return paint(militaryGlyph(props), [at[0] + slot.x * m, at[1] - slot.y * m], k);
        }
        return paint(militaryGlyph(props), at, militaryScale(props, context.resolution));
    },
    drawnOffset(feature: MilitaryFeature, resolution: number) {
        const slot = slotOf(feature);
        if (!slot) return null;
        const k = groupScale(resolution);
        return {x: slot.x * k, y: slot.y * k};
    },
    outline(feature: MilitaryFeature): ProjectedPosition[] {
        const at = anchorOf(feature);
        return at ? [at] : [];
    },
    // Any part of the symbol picks it: the editor tests the whole drawn box, not a circle round the anchor.
    pickBox(feature: MilitaryFeature, resolution: number) {
        const props = feature.properties?.military;
        if (!props) return null;
        if (isGroupName(props.name)) {
            // The bracket and its line: the units in it pick themselves.
            const b = groupLayoutOf(feature)?.pick;
            const k = groupScale(resolution);
            // Not drawn (no units, or not stacking): nothing to pick, not the circle round a location.
            return b ? {x: b.x * k, y: b.y * k, width: b.width * k, height: b.height * k} : {x: 0, y: 0, width: 0, height: 0};
        }
        if (!isMilitarySidc(props.name)) return null;
        const b = militaryBox(props);
        const k = slotOf(feature) ? groupScale(resolution) : militaryScale(props, resolution);
        return {x: b.x * k, y: b.y * k, width: b.width * k, height: b.height * k};
    },
    // The amplifiers measured on the map (5.3.7.13): drawn whether amplifiers are shown or not, as the
    // track's own geometry, under the symbol however it is drawn.
    underlay(feature: MilitaryFeature, context: PaintContext): Paint[] {
        const props = feature.properties?.military;
        const a = props?.amplifiers;
        // Almost no symbol has these: ask before projecting its location.
        if (!props || !a || !(a.AH || a.AI || a.AK)) return [];
        const at = anchorOf(feature);
        if (!at || !isMilitarySidc(props.name)) return [];
        // Drawn off the ground (up a leader line, or at its altitude in 3D), the frame is not on the ground the
        // underlay lies on: the pairing line runs between the locations, where the leader or drop lines meet
        // the ground, so each line carries the eye up to its frame. Measured toward a frame on the ground, it
        // started some way north of the location, on open ground, and further the further out the view.
        if (context.lifted) return dynamicAmplifierPaints(a, at, at, fromMercator(at)[1], pairedEnd(feature, a.AK, context.resolution, true));
        // The frame's center, for the pairing line: above the location for a headquarters, in its place for a
        // unit in a bracket.
        const slot = slotOf(feature) ?? {x: 0, y: 0};
        const c = militaryBox(props).center;
        const k = (slotOf(feature) ? groupScale(context.resolution) : militaryScale(props, context.resolution)) * context.resolution;
        return dynamicAmplifierPaints(a, at, [at[0] + (slot.x + c.x) * k, at[1] - (slot.y + c.y) * k], fromMercator(at)[1], pairedEnd(feature, a.AK, context.resolution));
    },
};

/** A saved symbol's location, for the renderers that draw point symbols as images. */
export const militaryPointOf = (f: MilitaryFeature): readonly number[] | null => (f.geometry.type === 'Point' ? f.geometry.coordinates : null);

/**
 * How a symbol stands on its leader line in 3D (MapLibre with terrain, or any renderer that lifts point
 * symbols): a dashed line, so it reads as a guide to the location and never as a mark of the symbol (a
 * staff, a speed leader).
 * A renderer's own leader options are laid over it.
 */
export const MILITARY_POINT_LEADER: PointLeader = {dashPx: [6, 4]};

/**
 * What a symbol's picture depends on, for the renderers' image caches: its properties less the amplifiers
 * measured on the map (drawn as marks under it), the display configuration and the registrations.
 */
export function militaryImageKey(f: MilitaryFeature): string {
    // Exactly what the picture draws (`pictured`: no text when amplifiers are hidden, the direction as Q),
    // so symbols that look alike share one image.
    const props = f.properties.military;
    // A move keeps the properties object, so a moving symbol's key is made once. Anything else that changes
    // the picture gives it new properties, a new configuration, new registrations or a change to a bracket
    // (a unit's place in one is in its picture; an undo can bring back properties from another arrangement).
    const known = imageKeys.get(props);
    if (known && known.config === config && known.extensions === extensionsVersion() && known.groups === groupsVersion) return known.key;
    const key = imageKeyOf(f, props);
    imageKeys.set(props, {config, extensions: extensionsVersion(), groups: groupsVersion, key});
    return key;
}

/** Each symbol's image key, by its properties object. */
const imageKeys = new WeakMap<MilitaryProperties, {config: MilitaryConfig; extensions: number; groups: number; key: string}>();

function imageKeyOf(f: MilitaryFeature, props: MilitaryProperties): string {
    // A bracket's picture is its layout; a unit in one is drawn in its place, which is in its image.
    if (isGroupName(props.name)) return JSON.stringify([props.name, groupLayoutOf(f)?.key ?? null, configKey()]);
    const slot = slotOf(f);
    return JSON.stringify([props.name, pictured(props) ?? null, slot ? null : (props.size ?? null), props.letterStandard ?? null, slot ? [Math.round(slot.x * 10), Math.round(slot.y * 10)] : null, configKey(), extensionsVersion()]);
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
export function militaryImage(props: MilitaryProperties, units?: readonly MilitaryProperties[]): MilitaryImage | undefined {
    if (props && isGroupName(props.name)) return units ? groupImage(units) : undefined;
    if (!props || !isMilitarySidc(props.name)) return undefined;
    const p = cleanProps(props);
    // Text outside the frame has the configured halo, as on OpenLayers and MapLibre (3 px), unless the
    // display options give one of their own.
    const display = drawOptions(p);
    const halo = display.textHalo === undefined ? {textHalo: 3, textHaloColor: haloColor()} : {};
    const r = renderSymbol(p.name, {...display, ...halo, size: config.symbolPx * POINT_SIZES[p.size ?? 'medium'], amplifiers: pictured(p)});
    if (!r.svg || !r.width) return undefined;
    return {svg: r.svg, url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(r.svg)}`, width: r.width, height: r.height, anchor: r.anchor, problems: r.problems};
}

/**
 * A bracket's picture (units at one location, `UNITS_AT_LOCATION`) from its units' saved properties, top to
 * bottom, as the maps draw it; undefined when not stacking (`stackUnits: false`: each unit is drawn alone) or with
 * no unit this family draws.
 */
function groupImage(units: readonly MilitaryProperties[]): MilitaryImage | undefined {
    if (!config.stackUnits) return undefined;
    const drawn = units.map(cleanProps).filter((u) => isMilitarySidc(u.name));
    if (!drawn.length) return undefined;
    const display = config.display;
    const halo = display.textHalo === undefined ? {textHalo: 3, textHaloColor: haloColor()} : {};
    const r = renderSymbolGroup(
        drawn.map((u) => ({sidc: u.name, amplifiers: pictured(u) ?? {}, ...(u.letterStandard ? {letterStandard: u.letterStandard} : {})})),
        {...display, ...halo, size: config.symbolPx},
    );
    if (!r.svg || !r.width) return undefined;
    return {svg: r.svg, url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(r.svg)}`, width: r.width, height: r.height, anchor: r.anchor, problems: r.problems};
}

/**
 * Saved symbols as a picture library places them: the features to draw, each with the units of its bracket
 * when it is one (looked up by id among the same features), and without the units a bracket draws. When not
 * stacking, brackets are left out and their units drawn alone.
 */
export function militaryPictures<F extends {readonly id?: string | number; readonly properties?: unknown}>(features: readonly F[]): {feature: F; props: MilitaryProperties; units?: MilitaryProperties[]}[] {
    const propsOf = (f: F) => (f.properties as {military?: MilitaryProperties} | null | undefined)?.military;
    const byId = new Map<string, MilitaryProperties>();
    for (const f of features) {
        const p = propsOf(f);
        if (p && f.id !== undefined) byId.set(String(f.id), p);
    }
    // Each unit goes to the first bracket that names it (a file could name it in two), and a bracket left with
    // fewer than two units is not drawn: its units are drawn alone.
    const inBracket = new Set<string>();
    const unitsOf = new Map<F, string[]>();
    for (const f of features) {
        const p = propsOf(f);
        if (!p || !isGroupName(p.name) || !config.stackUnits) continue;
        const ids = (p.members ?? []).filter((m) => byId.has(m) && !inBracket.has(m));
        if (ids.length < 2) continue;
        for (const m of ids) inBracket.add(m);
        unitsOf.set(f, ids);
    }
    const out: {feature: F; props: MilitaryProperties; units?: MilitaryProperties[]}[] = [];
    for (const f of features) {
        const p = propsOf(f);
        if (!p) continue;
        if (isGroupName(p.name)) {
            const ids = unitsOf.get(f);
            if (ids) out.push({feature: f, props: p, units: ids.map((m) => byId.get(m)!)});
            continue;
        }
        if (f.id !== undefined && inBracket.has(String(f.id))) continue;
        out.push({feature: f, props: p});
    }
    return out;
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
