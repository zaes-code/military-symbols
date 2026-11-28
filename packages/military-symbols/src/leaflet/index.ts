/**
 * @zaes/military-symbols/leaflet — military symbols on a Leaflet map: an icon per symbol anchored where
 * the standard puts its position, markers, and a layer for saved symbols (GeoJSON Points whose
 * `properties.military` holds the code, amplifiers, size and direction, as every renderer of this
 * library reads them) with the amplifiers measured on the ground drawn as lines.
 *
 * Leaflet is passed in, not imported (Leaflet 1.x reads the page when it loads, and a host may use the
 * global `L`): `const ms = leafletMilitarySymbols(L)`. Works with Leaflet 1.9 and 2.
 *
 *   const ms = leafletMilitarySymbols(L);
 *   ms.layer(featureCollection).addTo(map);
 *   ms.marker([35.3, -116.6], {name: '130310001412110000000000000000'}).addTo(map);
 *
 * Symbols draw with `configureMilitarySymbols`' size and display options, as on the other maps.
 *
 * @module @zaes/military-symbols/leaflet
 */
import type * as Leaflet from 'leaflet';
import {militaryGroundLines, militaryImage, militaryPictures, type MilitaryProperties} from '../map/index.js';

type LeafletNamespace = Pick<typeof Leaflet, 'Icon' | 'Marker' | 'Polyline' | 'LayerGroup'>;

export interface MilitaryLeaflet {
    /**
     * A Leaflet icon for a symbol, or undefined for a code this library does not draw. A bracket of units at one
     * location (`UNITS_AT_LOCATION`) takes its units' properties, top to bottom.
     */
    icon(symbol: MilitaryProperties | string, units?: readonly MilitaryProperties[]): Leaflet.Icon | undefined;
    /** A marker at `latlng` showing the symbol (undefined for a code this library does not draw). */
    marker(latlng: Leaflet.LatLngExpression, symbol: MilitaryProperties | string, options?: Leaflet.MarkerOptions): Leaflet.Marker | undefined;
    /** The amplifiers measured on the ground (AH, AI, AK) of a symbol at `latlng`, as Leaflet lines. */
    groundLines(latlng: Leaflet.LatLngExpression, symbol: MilitaryProperties): Leaflet.Polyline[];
    /**
     * A layer of saved symbols: each Point feature with `properties.military` as a marker over its ground
     * amplifiers, units at one location in their bracket. Features that are not drawable military symbols are
     * skipped.
     */
    layer(data: GeoJSON.FeatureCollection | readonly GeoJSON.Feature[], options?: {readonly marker?: Leaflet.MarkerOptions}): Leaflet.LayerGroup;
}

const asProps = (symbol: MilitaryProperties | string): MilitaryProperties => (typeof symbol === 'string' ? {name: symbol} : symbol);

function lonLatOf(latlng: Leaflet.LatLngExpression): [number, number] {
    if (Array.isArray(latlng)) return [Number(latlng[1]), Number(latlng[0])];
    const l = latlng as {lat: number; lng: number};
    return [l.lng, l.lat];
}

/** The helpers, bound to the Leaflet namespace a host uses (`L`, or `import * as L from 'leaflet'`). */
export function leafletMilitarySymbols(L: LeafletNamespace): MilitaryLeaflet {
    const icon = (symbol: MilitaryProperties | string, units?: readonly MilitaryProperties[]) => {
        const image = militaryImage(asProps(symbol), units);
        if (!image) return undefined;
        return new L.Icon({
            iconUrl: image.url,
            iconSize: [image.width, image.height],
            iconAnchor: [image.anchor.x, image.anchor.y],
            // The icon's own size; Leaflet's default stylesheet otherwise sizes marker icons.
            className: 'zaes-military-symbol',
        });
    };
    const marker: MilitaryLeaflet['marker'] = (latlng, symbol, options) => {
        const i = icon(symbol);
        return i ? new L.Marker(latlng, {...options, icon: i}) : undefined;
    };
    const groundLines: MilitaryLeaflet['groundLines'] = (latlng, symbol) =>
        militaryGroundLines(asProps(symbol), lonLatOf(latlng)).map((line) => {
            const latlngs = line.coordinates.map(([lon, lat]) => [lat, lon] as [number, number]);
            const style: Leaflet.PolylineOptions = {
                color: line.color,
                weight: line.widthPx,
                opacity: 1,
                interactive: false,
                ...(line.dashPx ? {dashArray: line.dashPx.join(' '), lineCap: 'butt'} : {}),
            };
            // A ring's last point is its first: a polyline draws it closed, with nothing to fill.
            return new L.Polyline(latlngs, style);
        });
    const layer: MilitaryLeaflet['layer'] = (data, options) => {
        const group = new L.LayerGroup();
        const features = Array.isArray(data) ? data : (data as GeoJSON.FeatureCollection).features;
        for (const {feature: f, props, units} of militaryPictures(features as readonly GeoJSON.Feature[])) {
            if (f.geometry?.type !== 'Point') continue;
            const [lon, lat] = f.geometry.coordinates;
            const i = icon(props, units);
            if (!i) continue;
            // A bracket's units' ground amplifiers, under it, as each unit's own.
            for (const p of units ?? [props]) for (const line of groundLines([lat, lon], p)) group.addLayer(line);
            group.addLayer(new L.Marker([lat, lon], {...options?.marker, icon: i}));
        }
        return group;
    };
    return {icon, marker, groundLines, layer};
}
