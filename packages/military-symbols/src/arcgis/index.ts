/**
 * @zaes/military-symbols/arcgis — military symbols for the ArcGIS Maps SDK for JavaScript (4.x): a
 * picture marker symbol per symbol, offset so the standard's position sits on the point, and graphics
 * for saved symbols (GeoJSON Points whose `properties.military` holds the code, amplifiers, size and
 * direction) with the amplifiers measured on the ground as polylines.
 *
 * Nothing of the SDK is imported: every value is the plain object the SDK autocasts (`{type:
 * 'picture-marker', ...}`), so this entry adds nothing to a host's bundle beyond itself and works in a
 * MapView and a SceneView alike.
 *
 *   import Graphic from '@arcgis/core/Graphic';
 *   layer.addMany(militaryGraphics(featureCollection).map((g) => new Graphic(g)));
 *
 * Symbols draw with `configureMilitarySymbols`' size and display options, as on the other maps.
 *
 * @module @zaes/military-symbols/arcgis
 */
import {militaryGroundLines, militaryImage, militaryPictures, type MilitaryProperties} from '../map/index.js';

/** Points per CSS pixel: the SDK sizes symbols in points. */
const PT = 0.75;

/** A picture marker symbol, as the SDK autocasts it. Sizes and offsets in points. */
export interface MilitaryPictureMarker {
    readonly type: 'picture-marker';
    readonly url: string;
    readonly width: number;
    readonly height: number;
    readonly xoffset: number;
    readonly yoffset: number;
}

/** The GeoJSON this entry reads: features, of which Points with `properties.military` are drawn. */
export interface MilitaryFeatureLike {
    readonly type?: string;
    readonly geometry: {readonly type: string; readonly coordinates?: unknown} | null;
    readonly properties?: Readonly<Record<string, unknown>> | null;
}

/** A graphic, as the SDK's `Graphic` constructor autocasts it. */
export interface MilitaryGraphic {
    readonly geometry:
        | {readonly type: 'point'; readonly longitude: number; readonly latitude: number}
        | {readonly type: 'polyline'; readonly paths: number[][][]; readonly spatialReference: {readonly wkid: 4326}};
    readonly symbol:
        | MilitaryPictureMarker
        | {readonly type: 'simple-line'; readonly color: string; readonly width: number; readonly style: 'solid' | 'short-dot'; readonly cap: 'butt' | 'round'};
    readonly attributes?: Readonly<Record<string, unknown>>;
}

/**
 * A symbol as a picture marker symbol. The SDK centers a picture on its point: the offsets move it so
 * the symbol's own position (the octagon's center, or a headquarters staff's foot) is on the point.
 * Undefined for a code this library does not draw. A bracket of units at one location (`UNITS_AT_LOCATION`) takes
 * its units' properties, top to bottom.
 */
export function militaryPictureMarker(symbol: MilitaryProperties | string, units?: readonly MilitaryProperties[]): MilitaryPictureMarker | undefined {
    const image = militaryImage(typeof symbol === 'string' ? {name: symbol} : symbol, units);
    if (!image) return undefined;
    return {
        type: 'picture-marker',
        url: image.url,
        width: image.width * PT,
        height: image.height * PT,
        // Positive x moves the picture right, positive y up.
        xoffset: (image.width / 2 - image.anchor.x) * PT,
        yoffset: (image.anchor.y - image.height / 2) * PT,
    };
}

/**
 * Graphics for saved symbols: each Point feature with `properties.military` as its ground amplifiers
 * (AH, AI, AK; drawn first, so under it) and its picture marker, the feature's properties as attributes; units at
 * one location in their bracket. Features that are not drawable military symbols are skipped.
 */
export function militaryGraphics(data: {readonly type?: string; readonly features: readonly MilitaryFeatureLike[]} | readonly MilitaryFeatureLike[]): MilitaryGraphic[] {
    const out: MilitaryGraphic[] = [];
    const features: readonly MilitaryFeatureLike[] = Array.isArray(data) ? data : (data as {features: readonly MilitaryFeatureLike[]}).features;
    for (const {feature: f, props, units} of militaryPictures(features as readonly (MilitaryFeatureLike & {readonly id?: string | number})[])) {
        const xy = f.geometry?.type === 'Point' ? (f.geometry.coordinates as number[]) : undefined;
        if (!xy || !Number.isFinite(xy[0]) || !Number.isFinite(xy[1])) continue;
        const [longitude, latitude] = xy;
        const marker = militaryPictureMarker(props, units);
        if (!marker) continue;
        // A bracket's units' ground amplifiers, under it, as each unit's own.
        for (const line of (units ?? [props]).flatMap((p) => militaryGroundLines(p, [longitude, latitude]))) {
            out.push({
                geometry: {type: 'polyline', paths: [line.coordinates.map(([x, y]) => [x, y])], spatialReference: {wkid: 4326}},
                // The SDK's dotted line is its own pattern; the standard asks only for uniform dots.
                symbol: {type: 'simple-line', color: line.color, width: line.widthPx * PT, style: line.dashPx ? 'short-dot' : 'solid', cap: line.dashPx ? 'butt' : 'round'},
                attributes: {...(f.properties ?? {}), groundAmplifier: true},
            });
        }
        out.push({geometry: {type: 'point', longitude, latitude}, symbol: marker, attributes: {...(f.properties ?? {})}});
    }
    return out;
}
