/**
 * The sample page's map engines, OpenLayers, MapLibre and MapLibre in 3D (terrain, symbols on leader
 * lines), behind one small handle so the page can switch between them; an extra engine (`extraTypes.ts`)
 * returns the same handle. Not published.
 *
 * Both use the OpenStreetMap standard tiles. The OSM Tile Usage Policy permits modest use and requires
 * the attribution to stay visible: never remove or hide the attribution control.
 */
import OlMap from 'ol/Map.js';
import View from 'ol/View.js';
import {defaults as defaultControls} from 'ol/control/defaults.js';
import TileLayer from 'ol/layer/Tile.js';
import {fromLonLat, toLonLat} from 'ol/proj.js';
import OSM from 'ol/source/OSM.js';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import 'ol/ol.css';
import type {MapHost, MilitaryCollection, ViewAdapter} from '@zaes/military-symbols/map';
import {MilitarySymbolsOpenLayers} from '@zaes/military-symbols/openlayers';
import {MilitarySymbolsMapLibre} from '@zaes/military-symbols/maplibre';
import type {DemoEngine} from './extraTypes';

/** The page's own engines, or an extra engine's id (`extraTypes.ts`). */
export type EngineName = 'openlayers' | 'maplibre' | 'maplibre3d' | (string & {});

/** The engines the page itself offers. */
export const OWN_ENGINES: readonly string[] = ['openlayers', 'maplibre', 'maplibre3d'];

/** Where the map is looking, in MapLibre zoom (512-pixel tiles). */
export interface ViewState {
    center: [number, number];
    zoom: number;
}

export interface EngineHandle {
    readonly name: EngineName;
    readonly view: ViewAdapter;
    /** The renderer, as the seam the editor attaches to. */
    readonly host: MapHost;
    viewState(): ViewState;
    zoomIn(): void;
    zoomOut(): void;
    /** 3D engines only: tilt by degrees, face north, and stand symbols on leader lines or lay them down. */
    tilt?(degrees: number): void;
    resetNorth?(): void;
    setLeaderLines?(on: boolean): void;
    refresh(): void;
    dispose(): void;
    /**
     * Draws another collection on the same map, under the edited one: the simulation's units, which the
     * editor, undo and saved files never see. Absent on an engine too slow for thousands of moving
     * symbols; the Simulation card is disabled there.
     */
    addCollection?(collection: MilitaryCollection): {refresh(): void; dispose(): void};
}

const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export function createEngine(name: EngineName, target: HTMLElement, collection: MilitaryCollection, state: ViewState, leaderLines = true, extras: readonly DemoEngine[] = []): Promise<EngineHandle> {
    if (name === 'openlayers') return Promise.resolve(openLayersEngine(target, collection, state));
    if (name === 'maplibre' || name === 'maplibre3d') return Promise.resolve(mapLibreEngine(target, collection, state, name === 'maplibre3d', leaderLines));
    const extra = extras.find((e) => e.id === name);
    if (!extra) return Promise.reject(new Error(`${name} is not an engine on this page`));
    return extra.create(target, collection, state, leaderLines);
}

function openLayersEngine(target: HTMLElement, collection: MilitaryCollection, state: ViewState): EngineHandle {
    const basemap = new TileLayer({source: new OSM(), className: 'military-basemap'});
    // OpenLayers' zoom counts 256-pixel tiles, one level above MapLibre's 512-pixel ones.
    const map = new OlMap({
        target,
        layers: [basemap],
        controls: defaultControls({zoom: false, rotate: false, attributionOptions: {collapsible: false}}),
        view: new View({center: fromLonLat(state.center), zoom: state.zoom + 1}),
    });
    const renderer = new MilitarySymbolsOpenLayers(map, collection);
    return {
        name: 'openlayers',
        view: renderer.view,
        host: renderer,
        viewState: () => {
            const v = map.getView();
            const c = toLonLat(v.getCenter() ?? [0, 0]);
            return {center: [c[0], c[1]], zoom: (v.getZoom() ?? 3) - 1};
        },
        // A canvas of its own, under the edited symbols': layers sharing a class share one canvas.
        addCollection: (other) => new MilitarySymbolsOpenLayers(map, other, {zIndex: 5, className: 'simulation-layer'}),
        zoomIn: () => map.getView().animate({zoom: (map.getView().getZoom() ?? 3) + 1, duration: 250}),
        zoomOut: () => map.getView().animate({zoom: (map.getView().getZoom() ?? 3) - 1, duration: 250}),
        refresh: () => renderer.refresh(),
        dispose: () => {
            renderer.dispose();
            map.setTarget(undefined);
        },
    };
}

function mapLibreEngine(target: HTMLElement, collection: MilitaryCollection, state: ViewState, tilted: boolean, leaderLines: boolean): EngineHandle {
    // MapLibre finds its worker from import.meta.url, which Vite's pre-bundling breaks: serve the copy
    // scripts/copy-maplibre-worker.mjs puts in public/.
    maplibregl.setWorkerUrl(`${import.meta.env.BASE_URL}maplibre-gl-worker.js`);
    const map = new maplibregl.Map({
        container: target,
        center: state.center,
        zoom: state.zoom,
        attributionControl: {compact: false},
        style: {
            version: 8,
            sources: {osm: {type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19, attribution: OSM_ATTRIBUTION}},
            // An opaque backdrop first: over a see-through map, MapLibre's terrain shows each tile's skirt
            // as a wall.
            layers: [
                {id: 'backdrop', type: 'background', paint: {'background-color': '#eef1f4'}},
                {id: 'osm', type: 'raster', source: 'osm'},
            ],
        },
    });
    if (tilted) {
        map.setMaxPitch(TILT.maxPitch);
        // 'load', not 'style.load': an inline style is set up inside the constructor, before a listener
        // could hear it.
        map.once('load', () => {
            addTerrain(map);
            map.on('zoomend', () => fitTerrain(map));
            map.easeTo({pitch: TILT.startPitch, bearing: TILT.startBearing, duration: 1200});
        });
    }
    // In 3D each symbol stands on a leader line (a lollipop), clear of the ground, unless switched off.
    const renderer = new MilitarySymbolsMapLibre(map, collection, {pointLeaders: tilted && leaderLines});
    return {
        name: tilted ? 'maplibre3d' : 'maplibre',
        ...(tilted
            ? {
                  tilt: (d: number) => map.easeTo({pitch: Math.min(TILT.maxPitch, Math.max(0, map.getPitch() + d)), duration: 300}),
                  resetNorth: () => map.easeTo({bearing: 0, pitch: TILT.startPitch, duration: 500}),
                  setLeaderLines: (on: boolean) => renderer.setLeaderLines(on),
              }
            : {}),
        view: renderer.view,
        host: renderer,
        viewState: () => {
            const c = map.getCenter();
            return {center: [c.lng, c.lat], zoom: map.getZoom()};
        },
        // Under the edited collection's layers (theirs start `military-`), lying on the map even in 3D.
        addCollection: (other) => {
            const first = map.getStyle().layers.find((l) => l.id.startsWith('military-'))?.id;
            return new MilitarySymbolsMapLibre(map, other, {idPrefix: 'simulation', ...(first ? {beforeId: first} : {})});
        },
        zoomIn: () => map.zoomIn({duration: 250}),
        zoomOut: () => map.zoomOut({duration: 250}),
        refresh: () => renderer.refresh(),
        dispose: () => {
            renderer.dispose();
            map.remove();
        },
    };
}

/**
 * MapLibre in 3D, as the other ZAES sample pages tilt it: Terrarium terrain (keyless, AWS Open Data) at
 * 1.5x from zoom 8 in, a hillshade under the symbols, a sky; opened at 60 degrees of pitch.
 */
const TILT = {maxPitch: 80, startPitch: 60, startBearing: -20, exaggeration: 1.5, terrainMinZoom: 8} as const;
const TERRAIN_TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const TERRAIN_ATTRIBUTION = 'Terrain Tiles: Mapzen, <a href="https://registry.opendata.aws/terrain-tiles/">AWS Open Data</a>';

function addTerrain(map: maplibregl.Map): void {
    // Two sources over the same tiles, as MapLibre advises: one shared steps the shading at tile seams.
    const dem = (attribution?: string): maplibregl.RasterDEMSourceSpecification => ({
        type: 'raster-dem',
        tiles: [TERRAIN_TILES],
        encoding: 'terrarium',
        tileSize: 256,
        maxzoom: 15,
        // Absent, not undefined: MapLibre's validation refuses an undefined attribution.
        ...(attribution ? {attribution} : {}),
    });
    if (!map.getSource('terrain')) map.addSource('terrain', dem(TERRAIN_ATTRIBUTION));
    if (!map.getSource('hillshade')) map.addSource('hillshade', dem());
    // Just above the basemap, under every symbol.
    const above = map.getStyle().layers.find((_, i, all) => all[i - 1]?.id === 'osm')?.id;
    if (!map.getLayer('hillshade')) {
        map.addLayer(
            {
                id: 'hillshade',
                type: 'hillshade',
                source: 'hillshade',
                paint: {'hillshade-exaggeration': 0.35, 'hillshade-shadow-color': '#3d4a57', 'hillshade-highlight-color': '#ffffff', 'hillshade-accent-color': '#5d6b78'},
            },
            above,
        );
    }
    map.setSky({'sky-color': '#7fb6e8', 'horizon-color': '#dcecf8', 'fog-color': '#eef3f7', 'sky-horizon-blend': 0.5, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.7, 'atmosphere-blend': 0.6});
    fitTerrain(map);
}

/**
 * Terrain only from TILT.terrainMinZoom in: further out, Terrarium's sea floor drew tile edges as pale
 * boxes over the ocean, and the relief is too small to see; the hillshade stays.
 */
function fitTerrain(map: maplibregl.Map): void {
    const want = map.getZoom() >= TILT.terrainMinZoom;
    if (want === !!map.getTerrain()) return;
    map.setTerrain(want ? {source: 'terrain', exaggeration: TILT.exaggeration} : null);
}
