/**
 * @zaes/military-symbols/editor — placing and editing military symbols on any map that implements the
 * engine's map host (the OpenLayers and MapLibre renderers here). The gestures and undo are
 * `@zaes/symbology-editor`'s, bound to military symbols: a symbol is placed with one click, has a
 * resize handle that steps through the three sizes, and a direction handle that sets its direction of
 * movement (amplifier Q, saved as `direction`).
 *
 * @module @zaes/military-symbols/editor
 */
import {SymbolInteraction, attachEditor, type DirectionRule, type EditorChrome, type EditorFamily, type EditorOptions, type SizeRule} from '@zaes/symbology-editor';
import {
    MILITARY_PAINTER,
    MILITARY_SCHEMA,
    POINT_SIZES,
    getMilitaryConfig,
    militaryScale,
    type MapHost,
    type MilitaryCollection,
    type MilitaryFeature,
    type MilitaryProperties,
    type PointSize,
    type ProjectedPosition,
    type ViewAdapter,
    UNITS_AT_LOCATION,
} from '../map/index.js';

export {HANDLE_RADIUS_PX, HIT_TOLERANCE_PX, SymbolHistory as MilitarySymbolsHistory} from '@zaes/symbology-editor';
export type {EditMode, EditorAction, EditorChange, EditorChrome, EditorListener, HandleLook, HandleMark, HandleRole, HistoryListener} from '@zaes/symbology-editor';
export type {HandleShape} from '../map/index.js';

/** How far from a symbol's anchor its handles sit, in CSS pixels at medium size: just past the octagon. */
const radiusPx = () => getMilitaryConfig().symbolPx * 0.62;

/** Direction of movement (Q): degrees clockwise from north, with a handle along it. */
const DIRECTION: DirectionRule<MilitaryProperties> = {
    get: (props) => props.direction,
    set: (degrees) => ({direction: ((degrees % 360) + 360) % 360}),
    tip: (anchor: ProjectedPosition, degrees: number, resolution: number, props: MilitaryProperties) => {
        const a = (degrees * Math.PI) / 180;
        const len = (radiusPx() * militaryScale(props, resolution) + 14) * resolution;
        return [anchor[0] + Math.sin(a) * len, anchor[1] + Math.cos(a) * len];
    },
};

/** A symbol's size: the three sizes, a drag rounded to the nearest; medium is written as no size. */
const SIZE: SizeRule<MilitaryProperties> = {
    get: (props, resolution) => militaryScale(props, resolution),
    set: (onScreen, resolution) => {
        const zoom = militaryScale({name: ''}, resolution);
        const scale = onScreen / zoom;
        const [size] = (Object.entries(POINT_SIZES) as [PointSize, number][]).reduce((best, s) => (Math.abs(s[1] - scale) < Math.abs(best[1] - scale) ? s : best));
        return {size: size === 'medium' ? undefined : size};
    },
    get radiusPx() {
        return radiusPx();
    },
};

/**
 * The editor's look for military symbols: orange handles and no selection outline drawn round a symbol
 * (the handles and the host's own selection display show it; picking is unaffected).
 */
export const MILITARY_CHROME: EditorChrome = {handleColor: 'rgb(255, 140, 0)', selectionColor: 'rgba(0, 0, 0, 0)', lineWidth: 2, selectionWidthPx: 0};

/** Military symbols as the editor sees them. */
export const MILITARY_EDITING: EditorFamily<'military', MilitaryProperties> = {
    schema: MILITARY_SCHEMA,
    painter: MILITARY_PAINTER,
    rotation: () => DIRECTION,
    size: () => SIZE,
    chrome: () => MILITARY_CHROME,
};

export interface MilitaryEditorOptions extends EditorOptions<MilitaryFeature> {
    /**
     * The handles' look, over the default: colors, and each kind of handle's shape, size and cross
     * (`handles: {anchor: {cross: true}, rotate: {shape: 'arrow'}, resize: {shape: 'square'}}`).
     * `setChrome` changes it later.
     */
    chrome?: Partial<EditorChrome>;
}

export class MilitarySymbolsInteraction extends SymbolInteraction<'military', MilitaryProperties> {
    declare readonly collection: MilitaryCollection;
    private readonly look: {chrome: Partial<EditorChrome>};

    /**
     * Hide a handle for every symbol with `allow` (`{rotate: false, resize: false}`), or for some with
     * `allowFor(feature, action)`; restyle the handles with `chrome`.
     */
    constructor(collection: MilitaryCollection, view: ViewAdapter, options: MilitaryEditorOptions = {}) {
        const {chrome, ...rest} = options;
        // The family reads its chrome at every paint, so `setChrome` takes effect at the next one.
        const look = {chrome: {...chrome}};
        // The host's own rule, kept apart: the rule the editor is given adds the group's to it.
        const host = {allowFor: rest.allowFor};
        const allowFor = groupRules(collection, host);
        super({...MILITARY_EDITING, chrome: () => ({...MILITARY_CHROME, ...look.chrome})}, collection, view, {...rest, allowFor});
        this.look = look;
        this.host = host;
        this.allowFor = allowFor;
    }

    private readonly host: {allowFor?: EditorOptions<MilitaryFeature>['allowFor']};
    private readonly allowFor: NonNullable<EditorOptions<MilitaryFeature>['allowFor']>;

    /** As the editor's; a host's `allowFor` applies with the rules for units at one location. */
    override setOptions(options: EditorOptions<MilitaryFeature>): void {
        // Called by the editor's own constructor, before this class has its rule.
        if (!this.allowFor) return super.setOptions(options);
        if ('allowFor' in options) this.host.allowFor = options.allowFor;
        super.setOptions({...options, allowFor: this.allowFor});
    }

    /** Replace the handles' look (over the default) and repaint. */
    setChrome(chrome: Partial<EditorChrome>): void {
        this.look.chrome = {...chrome};
        this.setOptions({});
    }
}

/**
 * Units at one location: a bracket and the units in it take no direction or size (the bracket draws them at
 * one size, and a direction is a unit's own once it stands alone). A unit's location handle is drawn over it, a
 * reticle unless the handles' anchor has a look of its own; dragging it, or the unit, takes the unit out. The
 * host's own `allowFor` still applies.
 */
function groupRules(collection: MilitaryCollection, host: {allowFor?: EditorOptions<MilitaryFeature>['allowFor']}): NonNullable<EditorOptions<MilitaryFeature>['allowFor']> {
    return (f, action) => {
        // Not stacking, a unit stands alone (and the bracket is not drawn): the rules do not apply.
        const stacked = getMilitaryConfig().stackUnits;
        const bracket = stacked && f.properties.military.name === UNITS_AT_LOCATION;
        const inBracket = stacked && collection.groupOf(String(f.id)) !== undefined;
        if ((bracket || inBracket) && (action === 'rotate' || action === 'resize')) return false;
        return host.allowFor ? host.allowFor(f, action) !== false : true;
    };
}

/** Edit on a map: any renderer that is the engine's map host. Returns the function that detaches. */
export function attachMilitaryEditor(host: MapHost, editor: MilitarySymbolsInteraction): () => void {
    return attachEditor(host, editor);
}
