/**
 * @zaes/military-symbols/map — military symbols as a family on the symbology engine: the saved
 * object, the store and the painter the map renderers and the editor share. No map library is
 * imported here; the renderers are `/openlayers` and `/maplibre`, the editor `/editor`.
 *
 * @module @zaes/military-symbols/map
 */
export {
    MILITARY_PAINTER,
    MILITARY_SCHEMA,
    MilitaryCollection,
    configureMilitarySymbols,
    getMilitaryConfig,
    isMilitarySidc,
    militaryDisplayName,
    militaryGlyph,
    militaryScale,
    militaryImage,
    militaryGroundLines,
    militaryPointOf,
    militaryImageKey,
    MILITARY_POINT_LEADER,
    militaryImageScale,
    militaryPictures,
    type MilitaryConfig,
    type MilitaryImage,
    type MilitaryGroundLine,
    type MilitaryFeature,
    type MilitaryProperties,
    UNITS_AT_LOCATION,
} from './family.js';
export {svgToGlyph} from './svgToGlyph.js';
export {extensionsVersion, onExtensionsChange} from '../extensions.js';
export {MAP_AMPLIFIERS} from '../amplifiers.js';
export {POINT_SIZES, drawnPoints, geometryForKind, isPointSize, toMercator, fromMercator} from '@zaes/symbology-engine';
export type {CollectionChange, CollectionListener, HandleShape, MapHost, Pixel, PointSize, PointerInput, ProjectedPosition, SkippedFeature, ViewAdapter} from '@zaes/symbology-engine';
