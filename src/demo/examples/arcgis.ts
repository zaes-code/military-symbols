// The sample symbols and the house symbols on an ArcGIS MapView (the SDK from its CDN), through @zaes/military-symbols/arcgis.
import {militaryGraphics} from '@zaes/military-symbols/arcgis';
import {configureMilitarySymbols} from '@zaes/military-symbols/map';
import {sampleFeatures} from '../samples';
import {setCustom} from '../custom';
import {customSampleFeatures} from '../customSamples';

type AmdRequire = (modules: string[], ready: (...m: any[]) => void) => void; // eslint-disable-line @typescript-eslint/no-explicit-any
const amd = (window as unknown as {require: AmdRequire}).require;

// The house icons (registerIcons), so the house symbols draw here as on the sample page.
setCustom('icons', true);
configureMilitarySymbols({symbolPx: 40, display: {textHalo: 3}});
amd(['esri/Map', 'esri/views/MapView', 'esri/layers/WebTileLayer', 'esri/layers/GraphicsLayer', 'esri/Graphic'], (EsriMap, MapView, WebTileLayer, GraphicsLayer, Graphic) => {
    // OpenStreetMap tiles: no ArcGIS basemap, so no API key.
    const osm = new WebTileLayer({urlTemplate: 'https://tile.openstreetmap.org/{level}/{col}/{row}.png', copyright: '© OpenStreetMap contributors'});
    const symbols = new GraphicsLayer();
    symbols.addMany(militaryGraphics([...sampleFeatures(), ...customSampleFeatures()]).map((g) => new Graphic(g)));
    const map = new EsriMap({layers: [osm, symbols]});
    // Padding keeps room for the text beside the symbols at the edges.
    const view = new MapView({container: 'view', map, center: [-116.57, 35.27], zoom: 12, padding: {top: 60, bottom: 60, left: 110, right: 110}});
    // Every symbol in view.
    void view.when(() => view.goTo(symbols.graphics.toArray(), {animate: false}));
    (window as unknown as {example: unknown}).example = {view, symbols};
});
