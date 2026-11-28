/**
 * @zaes/military-symbols/openlayers — military symbols on an OpenLayers map. The engine's renderer
 * drawing a {@link MilitaryCollection} with the military painter; it is a map host, so the editor
 * attaches to it. Its layers carry the class `military-layer`. The view must be EPSG:3857.
 *
 * @module @zaes/military-symbols/openlayers
 */
import type OlMap from 'ol/Map.js';
import {SymbolOpenLayers} from '@zaes/symbology-engine/openlayers';
import {MILITARY_PAINTER, militaryImageKey, militaryImageScale, militaryPointOf, type MilitaryCollection, type MilitaryFeature} from '../map/index.js';

export interface MilitaryOpenLayersOptions {
    /** Layer z-index; the editor's overlay goes one above. */
    zIndex?: number;
    /**
     * The layers' CSS class (default `military-layer`). OpenLayers draws consecutive layers with the same
     * class on one canvas; a second collection on the same map (another overlay of symbols) stacks
     * reliably under or over the first with a class of its own.
     */
    className?: string;
}

export class MilitarySymbolsOpenLayers extends SymbolOpenLayers<MilitaryFeature> {
    declare readonly collection: MilitaryCollection;

    constructor(map: OlMap, collection: MilitaryCollection, options: MilitaryOpenLayersOptions = {}) {
        // Every symbol is drawn as one image, shared by the symbols that look the same: OpenLayers replays
        // every mark of every symbol each frame, an image is one draw.
        super(map, collection, MILITARY_PAINTER, {
            ...options,
            className: options.className ?? 'military-layer',
            rendererName: 'MilitarySymbolsOpenLayers',
            pointImages: {pointOf: militaryPointOf, imageKey: militaryImageKey, scaleAt: militaryImageScale} as never,
        });
    }
}
