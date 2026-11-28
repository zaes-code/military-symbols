/**
 * @zaes/military-symbols/maplibre — military symbols on a MapLibre map. The engine's renderer drawing
 * a {@link MilitaryCollection} with the military painter; it is a map host, so the editor attaches to
 * it. Its source, layer and image ids start `military-` unless `idPrefix` says otherwise. Nothing
 * here imports `maplibre-gl` at run time: the map arrives as an argument.
 *
 * @module @zaes/military-symbols/maplibre
 */
import type {Map as MapLibreMap} from 'maplibre-gl';
import {SymbolMapLibre, type MapLibrePointLeaders} from '@zaes/symbology-engine/maplibre';
import {MILITARY_PAINTER, MILITARY_POINT_LEADER, militaryImageKey as imageKey, militaryImageScale as scaleAt, militaryPointOf as pointOf, type MilitaryCollection, type MilitaryFeature} from '../map/index.js';

/** A leader line's look: its length, colors, width, dashes and foot (the engine's PointLeader). */
export type MilitaryPointLeader = Omit<MapLibrePointLeaders<MilitaryFeature>, 'pointOf' | 'imageKey'>;

export interface MilitaryMapLibreOptions {
    /** Insert the layers below this layer id. */
    beforeId?: string;
    /** Prefix for the source, layer and image ids, when a map shows more than one collection. */
    idPrefix?: string;
    /**
     * Stand each symbol on a leader line (a lollipop), upright on screen: for a tilted map with
     * terrain, where a symbol lying on the ground is foreshortened and a ridge can hide it. `true` for
     * the military look ({@link MILITARY_POINT_LEADER}, dashed), or a look laid over it. Off, symbols
     * lie on the map.
     */
    pointLeaders?: boolean | MilitaryPointLeader;
}

export class MilitarySymbolsMapLibre extends SymbolMapLibre<MilitaryFeature> {
    declare readonly collection: MilitaryCollection;

    constructor(map: MapLibreMap, collection: MilitaryCollection, options: MilitaryMapLibreOptions = {}) {
        const {pointLeaders, ...rest} = options;
        // Every symbol is drawn as one image, so overlapping symbols cover each other whole, stacked in
        // the collection's order (MapLibre would otherwise draw all fills under all lines).
        super(map, collection, MILITARY_PAINTER, {
            ...rest,
            idPrefix: options.idPrefix ?? 'military',
            pointImages: {pointOf, imageKey, scaleAt},
            pointLeaders: leadersFor(pointLeaders),
        });
    }

    /** Stand the symbols on leader lines, or lay them on the map again (`false`), as a setting changes. */
    setLeaderLines(leaders: boolean | MilitaryPointLeader): void {
        this.setPointLeaders(leadersFor(leaders));
    }
}


function leadersFor(leaders: boolean | MilitaryPointLeader | undefined): MapLibrePointLeaders<MilitaryFeature> | undefined {
    if (!leaders) return undefined;
    return {...MILITARY_POINT_LEADER, ...(leaders === true ? {} : leaders), pointOf, imageKey, scaleAt};
}
