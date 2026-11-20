// The sample symbols and the house symbols on a Leaflet map, through @zaes/military-symbols/leaflet.
import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {leafletMilitarySymbols} from '@zaes/military-symbols/leaflet';
import {configureMilitarySymbols} from '@zaes/military-symbols/map';
import {sampleFeatures} from '../samples';
import {setCustom} from '../custom';
import {customSampleFeatures} from '../customSamples';

// The house icons (registerIcons), so the house symbols draw here as on the sample page.
setCustom('icons', true);
configureMilitarySymbols({symbolPx: 40, display: {textHalo: 3}});
const features = [...sampleFeatures(), ...customSampleFeatures()];
const map = new L.Map('map', {zoomSnap: 0.25});
new L.TileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 19, attribution: '&copy; OpenStreetMap contributors'}).addTo(map);
const ms = leafletMilitarySymbols(L);
const layer = ms.layer(features).addTo(map);
// Every symbol in view, with room for the text beside the ones at the edges.
map.fitBounds(L.latLngBounds(features.map((f) => [f.geometry.coordinates[1], f.geometry.coordinates[0]] as [number, number])), {padding: [90, 60]});
(window as unknown as {example: unknown}).example = {map, layer, ms};
