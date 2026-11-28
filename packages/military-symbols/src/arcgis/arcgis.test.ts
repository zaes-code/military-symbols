import {renderSymbol} from '@zaes/military-symbols';
import {militaryGraphics, militaryPictureMarker} from '@zaes/military-symbols/arcgis';
import {leafletMilitarySymbols} from '@zaes/military-symbols/leaflet';
import {configureMilitarySymbols, getMilitaryConfig} from '@zaes/military-symbols/map';

const ARMOR = '130310001612110000000000000000';
// A headquarters stands on its staff's foot, below the frame.
const HQ = '130310021612110000000000000000';

const feature = (name: string, extra: Record<string, unknown> = {}) => ({
    type: 'Feature' as const,
    geometry: {type: 'Point' as const, coordinates: [-116.6, 35.3]},
    properties: {military: {name, ...extra}},
});

beforeEach(() => configureMilitarySymbols({symbolPx: 40, display: {}, amplifiers: true}));

describe('ArcGIS', () => {
    it('sizes a picture marker in points and offsets it so the anchor is on the point', () => {
        for (const sidc of [ARMOR, HQ]) {
            const r = renderSymbol(sidc, {size: getMilitaryConfig().symbolPx});
            const m = militaryPictureMarker(sidc)!;
            expect(m.type).toBe('picture-marker');
            expect(m.width).toBeCloseTo(r.width * 0.75);
            expect(m.height).toBeCloseTo(r.height * 0.75);
            // The picture's center, moved by the offsets, puts the anchor on the point.
            expect(r.width / 2 - m.xoffset / 0.75).toBeCloseTo(r.anchor.x);
            expect(r.height / 2 + m.yoffset / 0.75).toBeCloseTo(r.anchor.y);
        }
        // A headquarters' anchor is below its center: the picture moves up.
        expect(militaryPictureMarker(HQ)!.yoffset).toBeGreaterThan(0);
    });

    it('draws saved symbols at their size, with their ground amplifiers under them', () => {
        const graphics = militaryGraphics({
            type: 'FeatureCollection',
            features: [
                feature(ARMOR, {size: 'large', amplifiers: {T: 'A1', AH: {shape: 'ellipse', semiMajor: 2000, semiMinor: 1000, orientation: 45}, AK: {to: [-116.5, 35.4]}}}),
                feature('not a code'),
                {type: 'Feature', geometry: {type: 'LineString', coordinates: [[0, 0], [1, 1]]}, properties: {military: {name: ARMOR}}},
            ],
        });
        expect(graphics.map((g) => g.geometry.type)).toEqual(['polyline', 'polyline', 'point']);
        const marker = graphics[2].symbol as {width: number};
        expect(marker.width).toBeCloseTo(renderSymbol(ARMOR, {size: 60, amplifiers: {T: 'A1'}}).width * 0.75);
        const ellipse = graphics[0].geometry as {paths: number[][][]};
        expect(ellipse.paths[0][0]).toEqual(ellipse.paths[0][ellipse.paths[0].length - 1]);
        const pairing = graphics[1].geometry as {paths: number[][][]};
        expect(pairing.paths[0][1][0]).toBeCloseTo(-116.5);
        expect(pairing.paths[0][1][1]).toBeCloseTo(35.4);
    });
});

describe('Leaflet', () => {
    /** Records what the helpers build; Node has no Leaflet. */
    class Layer {
        constructor(
            readonly kind: string,
            readonly a: unknown,
            readonly b?: unknown,
        ) {}
    }
    const L = {
        Icon: class extends Layer {
            constructor(o: unknown) {
                super('icon', o);
            }
        },
        Marker: class extends Layer {
            constructor(at: unknown, o: unknown) {
                super('marker', at, o);
            }
        },
        Polyline: class extends Layer {
            constructor(at: unknown, o: unknown) {
                super('line', at, o);
            }
        },
        LayerGroup: class {
            readonly layers: Layer[] = [];
            addLayer(l: Layer) {
                this.layers.push(l);
                return this;
            }
        },
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ms = leafletMilitarySymbols(L as any);

    it('lays out a bracket of units as one marker', () => {
        const units = ['161100', '161300'].map((entity, i) => ({...feature(`1303100015${entity}00000000000000`), id: `u${i}`}));
        const bracket = {...feature('units-at-location', {members: ['u0', 'u1']}), id: 'b'};
        const group = ms.layer([bracket, ...units]) as unknown as {layers: Layer[]};
        expect(group.layers.filter((l) => l.kind === 'marker')).toHaveLength(1);
    });

    it('anchors an icon where the standard puts the position', () => {
        const r = renderSymbol(HQ, {size: 40});
        const icon = ms.icon(HQ) as unknown as Layer;
        const o = icon.a as {iconSize: number[]; iconAnchor: number[]; iconUrl: string};
        expect(o.iconSize).toEqual([r.width, r.height]);
        expect(o.iconAnchor).toEqual([r.anchor.x, r.anchor.y]);
        expect(o.iconUrl.startsWith('data:image/svg+xml')).toBe(true);
        expect(ms.icon('nonsense')).toBeUndefined();
    });

    it('builds a layer of markers over their ground amplifiers, dotted where the standard dots them', () => {
        const group = ms.layer([feature(ARMOR, {amplifiers: {AI: {shape: 'line', from: [-116.7, 35.2]}}}), feature('nonsense')]) as unknown as {layers: Layer[]};
        expect(group.layers.map((l) => l.kind)).toEqual(['line', 'marker']);
        const line = group.layers[0];
        const [lat, lon] = (line.a as number[][])[0];
        expect([lat, lon].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([35.2, -116.7]);
        expect((line.b as {dashArray: string}).dashArray).toBe('2 4');
        expect(group.layers[1].a).toEqual([35.3, -116.6]);
    });
});

describe('units at one location in picture libraries', () => {
    afterEach(() => configureMilitarySymbols({stackUnits: true}));
    const units = ['161100', '161300', '163600'].map((entity, i) => ({...feature(`1303100015${entity}00000000000000`, {amplifiers: {T: `CO ${i}`}}), id: `u${i}`}));
    const bracket = {...feature('units-at-location', {members: ['u0', 'u1', 'u2']}), id: 'b'};
    const file = [bracket, ...units];

    it('draws a bracket as one picture of its units, and not each unit again', () => {
        const graphics = militaryGraphics(file);
        const points = graphics.filter((g) => g.geometry.type === 'point');
        expect(points).toHaveLength(1);
        expect(points[0]!.attributes!.military).toMatchObject({name: 'units-at-location'});
        // Three units, one above another: much taller than one.
        const one = militaryPictureMarker(units[0]!.properties.military)!;
        expect((points[0]!.symbol as {height: number}).height).toBeGreaterThan(one.height * 2.5);
    });

    it('draws each unit alone when not stacking', () => {
        configureMilitarySymbols({stackUnits: false});
        expect(militaryGraphics(file).filter((g) => g.geometry.type === 'point')).toHaveLength(3);
    });

    it('gives a unit named by two brackets to the first only', () => {
        const second = {...feature('units-at-location', {members: ['u0', 'u1']}), id: 'b2'};
        const points = militaryGraphics([bracket, second, ...units]).filter((g) => g.geometry.type === 'point');
        // The first takes all three; the second is left with none, so it is not drawn and no unit is drawn twice.
        expect(points).toHaveLength(1);
    });

    it('draws units alone when their bracket names fewer than two of them', () => {
        const lone = {...bracket, properties: {military: {name: 'units-at-location', members: ['u0', 'gone']}}};
        expect(militaryGraphics([lone, ...units]).filter((g) => g.geometry.type === 'point')).toHaveLength(3);
    });
});
