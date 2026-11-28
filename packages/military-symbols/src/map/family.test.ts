import {formatNumericSidc} from '@zaes/sidc';
import {renderSymbol} from '@zaes/military-symbols';
import {
    MILITARY_PAINTER,
    MilitaryCollection,
    configureMilitarySymbols,
    getMilitaryConfig,
    isMilitarySidc,
    militaryDisplayName,
    militaryImageKey,
    militaryImageScale,
    UNITS_AT_LOCATION,
    svgToGlyph,
    toMercator,
    type MilitaryFeature,
} from '@zaes/military-symbols/map';
import {GLYPH_PX, type Paint} from '@zaes/symbology-engine';

const code = (fields: Parameters<typeof formatNumericSidc>[0]) => formatNumericSidc(fields);
const INFANTRY = code({standardIdentity: '3', symbolSet: '10', entityCode: '121100'});
const point = (name: string, props: Partial<MilitaryFeature['properties']['military']> = {}): MilitaryFeature => ({
    type: 'Feature',
    geometry: {type: 'Point', coordinates: [10, 50]},
    properties: {military: {name, ...props}},
});

/** The bounds of a set of marks, in projected meters. */
function bounds(paints: Paint[]): [number, number, number, number] {
    const xs: number[] = [];
    const ys: number[] = [];
    for (const p of paints) {
        const g = p.geometry;
        const pts = g.type === 'Point' ? [g.coordinates] : g.type === 'LineString' ? g.coordinates : g.coordinates.flat();
        for (const [x, y] of pts) {
            xs.push(x);
            ys.push(y);
        }
    }
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

afterEach(() => configureMilitarySymbols({symbolPx: 40, display: {}, amplifiers: true}));

describe('the military family on the engine', () => {
    it('knows the codes it draws: framed symbols and single points, not multipoint control measures or METOC', () => {
        expect(isMilitarySidc(INFANTRY)).toBe(true);
        expect(isMilitarySidc(code({standardIdentity: '6', symbolSet: '25', entityCode: '340900'}))).toBe(true); // Destroy, a point
        expect(isMilitarySidc(code({standardIdentity: '3', symbolSet: '25', entityCode: '110100'}))).toBe(false); // Boundary, a line
        expect(isMilitarySidc(code({standardIdentity: '3', symbolSet: '45', entityCode: '110100'}))).toBe(false);
        expect(isMilitarySidc('nonsense')).toBe(false);
        expect(militaryDisplayName(INFANTRY)).toBe('Movement and Maneuver › Infantry');
    });

    it('stores what it knows and drops the rest', () => {
        const c = new MilitaryCollection();
        const id = c.add(point(INFANTRY, {amplifiers: {T: '1-66', Q: 90, G: '' as string}, size: 'large', direction: 450, junk: 1} as never));
        expect(c.get(id)?.properties.military).toEqual({name: INFANTRY, amplifiers: {T: '1-66', Q: 90}, size: 'large', direction: 90});
        const loaded = new MilitaryCollection().load({type: 'FeatureCollection', features: [point('not a code')]});
        expect(loaded.skipped).toHaveLength(1);
    });

    it('paints a symbol as lines, fills and text around its anchor, and outlines it by the anchor', () => {
        const f = point(INFANTRY);
        const resolution = 10;
        const paints = MILITARY_PAINTER.paint(f, {resolution});
        expect(paints.length).toBeGreaterThan(2);
        const at = toMercator([10, 50]);
        const [x0, y0, x1, y1] = bounds(paints);
        // About 40 px of octagon at 10 m a pixel: the frame spans some 400 m, centered on the anchor.
        expect((x0 + x1) / 2).toBeCloseTo(at[0], -1);
        expect((y0 + y1) / 2).toBeCloseTo(at[1], -1);
        expect(y1 - y0).toBeGreaterThan(250);
        expect(y1 - y0).toBeLessThan(500);
        expect(MILITARY_PAINTER.outline(f)).toEqual([at]);
    });

    it('anchors a headquarters at the foot of its staff', () => {
        const hq = code({standardIdentity: '3', symbolSet: '10', hqTfDummy: '2', entityCode: '121100'});
        const [, y0, , y1] = bounds(MILITARY_PAINTER.paint(point(hq), {resolution: 10}));
        const at = toMercator([10, 50]);
        // Everything is above the anchor (y up in projected meters).
        expect(y0).toBeGreaterThan(at[1] - 20);
        expect(y1).toBeGreaterThan(at[1] + 300);
    });

    it('draws sizes and the configured size', () => {
        const width = (props: Parameters<typeof point>[1] = {}) => {
            const [x0, , x1] = bounds(MILITARY_PAINTER.paint(point(INFANTRY, props), {resolution: 10}));
            return x1 - x0;
        };
        expect(width({size: 'large'}) / width()).toBeCloseTo(1.5, 1);
        expect(width({size: 'small'}) / width()).toBeCloseTo(0.75, 1);
        const medium = width();
        configureMilitarySymbols({symbolPx: 80});
        expect(width() / medium).toBeCloseTo(2, 1);
        expect(getMilitaryConfig().symbolPx).toBe(80);
    });

    it('draws amplifiers as text marks, and the saved direction as Q', () => {
        const texts = (props: Parameters<typeof point>[1]) => MILITARY_PAINTER.paint(point(INFANTRY, props), {resolution: 10}).filter((p) => p.text).map((p) => p.text!.text);
        expect(texts({amplifiers: {T: '1-66'}})).toContain('1-66');
        configureMilitarySymbols({amplifiers: false});
        expect(texts({amplifiers: {T: '1-66'}})).not.toContain('1-66');
        const withArrow = MILITARY_PAINTER.paint(point(INFANTRY, {direction: 90}), {resolution: 10});
        expect(withArrow.length).toBeGreaterThan(MILITARY_PAINTER.paint(point(INFANTRY), {resolution: 10}).length);
    });

    it('converts every element and transform the drawings use', () => {
        // Defeat is wrapped in a scaling group; text, polygons and paths each convert.
        const defeat = renderSymbol(code({standardIdentity: '6', symbolSet: '25', entityCode: '344300'}), {size: 100});
        const glyph = svgToGlyph(defeat, GLYPH_PX);
        expect(glyph.parts.length).toBeGreaterThan(3);
        expect(glyph.parts.some((p) => 'text' in p && p.text === 'D')).toBe(true);
        // One glyph unit is one pixel of the rendered symbol.
        expect((glyph.scale ?? 1) * GLYPH_PX * (Number(/viewBox="[-\d.]+ [-\d.]+ ([\d.]+)/.exec(defeat.svg)![1]) / defeat.width)).toBeCloseTo(1, 3);
    });

    it('picks a symbol anywhere it is drawn, a headquarters by its frame well above its anchor', () => {
        const hq = point(code({standardIdentity: '3', symbolSet: '10', hqTfDummy: '2', amplifyingDescriptor: '16', entityCode: '121100'}));
        const box = MILITARY_PAINTER.pickBox!(hq, 10)!;
        // The anchor is the staff's foot: the box reaches far above it, and ends at it.
        expect(box.y).toBeLessThan(-40);
        expect(Math.abs(box.y + box.height)).toBeLessThan(3);
        const plain = MILITARY_PAINTER.pickBox!(point(INFANTRY), 10)!;
        expect(plain.y).toBeLessThan(0);
        expect(plain.y + plain.height).toBeGreaterThan(0);
        // A large symbol's box is larger.
        expect(MILITARY_PAINTER.pickBox!(point(INFANTRY, {size: 'large'}), 10)!.width).toBeGreaterThan(plain.width);
    });

    it('gives a halo to text outside the frame only, not to the letters drawn in it', () => {
        // Land unit with sector 1 modifier F (inside the frame) and amplifier T (beside it).
        const r = renderSymbol(code({standardIdentity: '3', symbolSet: '10', entityCode: '121100', sector1: '26'}), {size: 100, amplifiers: {T: '1-66'}});
        const texts = svgToGlyph(r, GLYPH_PX).parts.filter((p): p is Extract<typeof p, {text: string}> => 'text' in p);
        expect(texts.find((t) => t.text === 'F')?.halo).toBe(false);
        expect(texts.find((t) => t.text === '1-66')?.halo).toBeUndefined();
    });

    it('keeps a hole drawn by winding (nonzero in SVG) a hole on the map', () => {
        // Enclosed Facility (20 121001): its dome outline is two contours wound apart, no fill-rule.
        const r = renderSymbol(code({standardIdentity: '3', symbolSet: '20', entityCode: '121001'}), {size: 100});
        const shapes = svgToGlyph(r, GLYPH_PX).parts.filter((p): p is Extract<typeof p, {d: string}> => 'd' in p);
        const rings = shapes.filter((p) => p.fill === '#000000' && (p.d.match(/M/g) ?? []).length === 2);
        expect(rings.length).toBeGreaterThan(0);
        for (const ring of rings) expect(ring.evenOdd).toBe(true);
    });

    it('keeps a shape drawn in a hole that starts on the ring around it', () => {
        // As 2525C's hostile infantry draws its X in the oval's opening, wound as the oval, each arm's end
        // overlapping the oval's ring: a bar across a square's opening, starting in the ring.
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100"><path d="M0 0H100V100H0Z M10 10V90H90V10Z M5 45H70V55H5Z"/></svg>';
        const parts = svgToGlyph({svg, width: 100, height: 100, anchor: {x: 50, y: 50}} as never, 100).parts;
        const contours = parts.flatMap((p) => ('d' in p ? (p.d.match(/M/g) ?? []) : []));
        expect(contours).toHaveLength(3);
    });
});

describe('direction of movement on the map', () => {
    it('points the arrow at its bearing, clockwise from north, in map coordinates', () => {
        const paints = MILITARY_PAINTER.paint(point(INFANTRY, {direction: 45}), {resolution: 10});
        const plain = MILITARY_PAINTER.paint(point(INFANTRY), {resolution: 10});
        // The arrowhead is the filled triangle the plain symbol does not have.
        const heads = paints.filter((p) => p.fill && p.geometry.type === 'Polygon' && !plain.some((q) => JSON.stringify(q.geometry) === JSON.stringify(p.geometry)));
        expect(heads.length).toBeGreaterThan(0);
        const ring = (heads[heads.length - 1].geometry as {coordinates: [number, number][][]}).coordinates[0];
        const tip = ring.reduce((a, b) => (a[0] + a[1] > b[0] + b[1] ? a : b));
        const at = toMercator([10, 50]);
        // Land: the arrow leaves below the frame, then runs north-east: its tip right of the anchor and above the stem's foot.
        const [, minY] = [0, Math.min(...paints.flatMap((p) => (p.geometry.type === 'LineString' ? p.geometry.coordinates.map((c) => c[1]) : [])))];
        expect(tip[0]).toBeGreaterThan(at[0]);
        expect(tip[1]).toBeGreaterThan(minY);
    });
});

describe('amplifiers measured on the map (AH, AI, AK)', () => {
    const at = toMercator([10, 50]);
    // Ground meters to projected meters at latitude 50.
    const k = 1 / Math.cos((50 * Math.PI) / 180);
    const under = (amplifiers: object, name = INFANTRY) => MILITARY_PAINTER.underlay!(point(name, {amplifiers: amplifiers as never}), {resolution: 10});

    it('draws an ellipse area of uncertainty round the symbol, its major axis along the orientation', () => {
        const [p] = under({AH: {shape: 'ellipse', semiMajor: 1000, semiMinor: 400, orientation: 0}});
        const [x0, y0, x1, y1] = bounds([p]);
        expect((y1 - y0) / 2 / k).toBeCloseTo(1000, 0);
        expect((x1 - x0) / 2 / k).toBeCloseTo(400, 0);
        expect(((x0 + x1) / 2 - at[0]) / k).toBeCloseTo(0, 3);
        expect(p.stroke?.dashPx).toBeUndefined();
    });

    it('draws a line of bearing with dotted bearing error lines', () => {
        const paints = under({AH: {shape: 'bearing', bearing: 90, range: 2000, error: 10}});
        expect(paints).toHaveLength(3);
        const solid = paints.find((p) => !p.stroke?.dashPx)!;
        const end = (solid.geometry.coordinates as number[][])[1];
        expect((end[0] - at[0]) / k).toBeCloseTo(2000, 0);
        expect(paints.filter((p) => p.stroke?.dashPx)).toHaveLength(2);
    });

    it('draws a dotted dead reckoning trailer from the last reported position, and a farthest-on circle', () => {
        const [line] = under({AI: {shape: 'line', from: [9.9, 50]}});
        expect(line.stroke?.dashPx).toBeTruthy();
        expect((line.geometry.coordinates as number[][])[1]).toEqual(at);
        const [circle] = under({AI: {shape: 'circle', radius: 500}});
        expect(circle.geometry.type).toBe('Polygon');
        expect((bounds([circle])[2] - at[0]) / k).toBeCloseTo(500, 0);
    });

    it('draws a pairing line from the center of the frame, above the location for a headquarters', () => {
        const [plain] = under({AK: {to: [10.1, 50]}});
        // Within a pixel (10 m at this resolution) of the location: the octagon's center is the anchor.
        const start = (plain.geometry.coordinates as number[][])[0];
        expect(Math.hypot(start[0] - at[0], start[1] - at[1])).toBeLessThan(10);
        const hq = code({standardIdentity: '3', symbolSet: '10', entityCode: '121100', hqTfDummy: '2'});
        const [line] = under({AK: {to: [10.1, 50]}}, hq);
        expect((line.geometry.coordinates as number[][])[0][1]).toBeGreaterThan(at[1]);
    });

    it('keeps only well-formed ones and leaves the symbol\'s picture alone', () => {
        const c = new MilitaryCollection();
        const id = c.add(point(INFANTRY, {amplifiers: {T: 'A', AH: {shape: 'ellipse', semiMajor: -1, semiMinor: 1, orientation: 0}, AK: {to: [10.1, 50]}} as never}));
        expect(c.get(id)!.properties.military.amplifiers).toEqual({T: 'A', AK: {to: [10.1, 50]}});
        const plain = MILITARY_PAINTER.paint(point(INFANTRY, {amplifiers: {T: 'A'}}), {resolution: 10});
        const paired = MILITARY_PAINTER.paint(point(INFANTRY, {amplifiers: {T: 'A', AK: {to: [10.1, 50]}} as never}), {resolution: 10});
        expect(paired).toEqual(plain);
    });
});

describe('planned status on the map', () => {
    // A planned frame's dashes are filled shapes, one per dash (a whole corner's L one shape): far more
    // black filled polygons than the solid frame draws. Before, the dismounted hexagon and the unknown
    // space frame were one filled shape with a dashed outline, which the engine strokes solid.
    const dashed = (name: string) =>
        MILITARY_PAINTER.paint(point(name), {resolution: 10}).filter((p) => p.geometry.type === 'Polygon' && p.fill?.color === '#000000' && (p.geometry.coordinates[0].length ?? 0) < 40);

    it('draws every planned frame shape dashed, the dismounted hexagon included', () => {
        for (const symbolSet of ['01', '05', '10', '11', '15', '20', '27', '30', '35', '40', '50', '60']) {
            for (const standardIdentity of ['1', '3', '4', '6']) {
                // Set 27's root (000000) is not placed on the map: its first entity stands in.
                const entityCode = symbolSet === '27' ? '110201' : '000000';
                const name = code({standardIdentity, symbolSet, status: '1', entityCode});
                const solid = dashed(code({standardIdentity, symbolSet, entityCode})).length;
                expect(dashed(name).length, `${symbolSet} identity ${standardIdentity}`).toBeGreaterThan(solid + 10);
            }
        }
    });

    it('keeps the hexagon filled under its dashed outline', () => {
        const name = code({standardIdentity: '3', symbolSet: '27', status: '1', entityCode: '110201'});
        const paints = MILITARY_PAINTER.paint(point(name), {resolution: 10});
        expect(paints.some((p) => p.fill && p.geometry.type === 'Polygon')).toBe(true);
        expect(dashed(name).length).toBeGreaterThan(10);
    });
});

describe('open frames on the map', () => {
    it('strokes an air frame only where it runs, not across its open side', () => {
        // The friend air dome is a filled path open at the bottom: SVG strokes the dome alone, the engine a
        // filled shape's whole ring, so its outline is a line of its own.
        const glyph = svgToGlyph(renderSymbol(code({standardIdentity: '3', symbolSet: '01', entityCode: '110000'})), GLYPH_PX);
        const strokes = glyph.parts.filter((p) => 'd' in p && p.stroke && p.stroke !== 'none' && (p.width ?? 0) > 1);
        expect(strokes.length).toBeGreaterThan(0);
        for (const p of strokes) {
            if (!('d' in p)) continue;
            // A filled shape the engine would close is never stroked; the dome's line is an open path.
            expect(p.fill === 'none' || p.d.endsWith('Z'), p.d.slice(0, 40)).toBe(true);
        }
        expect(strokes.some((p) => 'd' in p && p.fill === 'none' && !p.d.endsWith('Z'))).toBe(true);
    });
});

describe('SVG drawing rules on the map', () => {
    const glyphOf = (fields: Parameters<typeof code>[0]) => svgToGlyph(renderSymbol(code(fields)), GLYPH_PX);

    it('ends and turns strokes as the SVG does: butt ends and mitered corners by default', () => {
        const air = glyphOf({standardIdentity: '3', symbolSet: '01', entityCode: '110000'});
        const strokes = air.parts.filter((p) => 'd' in p && p.stroke && p.stroke !== 'none');
        expect(strokes.length).toBeGreaterThan(0);
        for (const p of strokes) expect('d' in p && [p.cap, p.join]).toEqual(['butt', 'miter']);
    });

    it('writes text in its SVG weight and sans-serif, as 5.3.7 asks', () => {
        const pullUp = glyphOf({standardIdentity: '3', symbolSet: '25', entityCode: '180400'});
        const texts = pullUp.parts.filter((p) => 'text' in p);
        expect(texts.length).toBeGreaterThan(0);
        // Its PUP is bold, as its plate sets it; the division's XX regular.
        for (const t of texts) expect('text' in t && [t.serif, t.weight]).toEqual([undefined, 700]);
        const division = glyphOf({standardIdentity: '3', symbolSet: '10', entityCode: '110000', amplifyingDescriptor: '21'});
        const xx = division.parts.filter((p) => 'text' in p);
        expect(xx.length).toBeGreaterThan(0);
        for (const t of xx) expect('text' in t && [t.serif, t.weight]).toEqual([undefined, 400]);
    });

    it('keeps an outline drawn over text (white letters outlined in black)', () => {
        const lander = glyphOf({standardIdentity: '3', symbolSet: '05', entityCode: '121300'});
        const outlined = lander.parts.filter((p) => 'text' in p && p.outline);
        expect(outlined.length).toBeGreaterThan(0);
        for (const t of outlined) expect('text' in t && t.outline!.width).toBeGreaterThan(0);
    });
});

describe('symbols shrink as the map zooms out (fullSizeScale)', () => {
    afterEach(() => configureMilitarySymbols({fullSizeScale: 0}));
    // Projected meters a CSS pixel at map scale 1:N (96 pixels an inch).
    const at = (n: number) => (n * 0.0254) / 96;

    it('takes a full-size scale closer than 1:5,000 as 1:5,000', () => {
        configureMilitarySymbols({fullSizeScale: 1000});
        expect(getMilitaryConfig().fullSizeScale).toBe(5000);
        configureMilitarySymbols({fullSizeScale: 0});
        expect(getMilitaryConfig().fullSizeScale).toBe(0);
    });

    it('never shrinks without a scale', () => {
        expect(militaryImageScale(at(5_000_000))).toBe(1);
    });

    it('is full size to the scale, half at four times it, never below half', () => {
        configureMilitarySymbols({fullSizeScale: 50_000});
        expect(militaryImageScale(at(25_000))).toBe(1);
        expect(militaryImageScale(at(50_000))).toBeCloseTo(1);
        expect(militaryImageScale(at(200_000))).toBeCloseTo(0.5);
        expect(militaryImageScale(at(10_000_000))).toBe(0.5);
    });
});

describe('units at one location', () => {
    // A friendly land unit at company echelon.
    const unit = (entity: string) => `1303100015${entity}00000000000000`;
    const point = (lon: number, lat: number) => ({type: 'Point' as const, coordinates: [lon, lat]});
    const add = (c: MilitaryCollection, entity: string, lon = 0, lat = 0) => c.add({type: 'Feature', geometry: point(lon, lat), properties: {military: {name: unit(entity)}}});
    const at = (c: MilitaryCollection, id: string) => (c.get(id)!.geometry as {coordinates: number[]}).coordinates;
    const settle = () => new Promise((r) => setTimeout(r, 0));
    const group = () => {
        const c = new MilitaryCollection();
        const ids = [add(c, '161100'), add(c, '161300', 1, 1), add(c, '163600', 2, 2)];
        const bracket = c.groupAtLocation(ids)!;
        return {c, ids, bracket};
    };

    it("brackets units at the first unit's location, each drawn in its place, one above another", () => {
        const {c, ids, bracket} = group();
        expect(c.get(bracket)!.properties.military).toEqual({name: UNITS_AT_LOCATION, members: ids});
        for (const id of ids) {
            expect(at(c, id)).toEqual([0, 0]);
            expect(c.groupOf(id)).toBe(bracket);
        }
        const offsets = ids.map((id) => MILITARY_PAINTER.drawnOffset!(c.get(id)!, 1)!);
        expect(offsets[0]!.y).toBeLessThan(offsets[1]!.y);
        expect(offsets[1]!.y).toBeLessThan(offsets[2]!.y);
        expect(offsets.every((o) => o.x > 0 && o.x === offsets[0]!.x)).toBe(true);
        // The bracket is picked by its line, left of the units.
        const box = MILITARY_PAINTER.pickBox!(c.get(bracket)!, 1)!;
        expect(box.x + box.width).toBeLessThan(offsets[0]!.x);
        expect(MILITARY_PAINTER.drawnOffset!(c.get(bracket)!, 1)).toBeNull();
    });

    it('moves its units with it', () => {
        const {c, ids, bracket} = group();
        c.setPoints(bracket, [[5, 6]]);
        for (const id of ids) expect(at(c, id)).toEqual([5, 6]);
    });

    it('lets a unit moved off its location go, and goes when one unit is left', () => {
        const {c, ids, bracket} = group();
        c.setPoints(ids[1]!, [[3, 3]]);
        expect(c.groupOf(ids[1]!)).toBeUndefined();
        expect(c.get(bracket)!.properties.military.members).toEqual([ids[0], ids[2]]);
        expect(MILITARY_PAINTER.drawnOffset!(c.get(ids[1]!)!, 1)).toBeNull();
        c.setPoints(ids[0]!, [[4, 4]]);
        expect(c.has(bracket)).toBe(false);
        expect(c.groupOf(ids[2]!)).toBeUndefined();
        expect(at(c, ids[2]!)).toEqual([0, 0]);
    });

    it('takes its units when it is removed, and ungroup leaves them', async () => {
        const one = group();
        one.c.remove(one.bracket);
        await settle();
        expect(one.c.size).toBe(0);
        const two = group();
        two.c.ungroup(two.bracket);
        expect(two.c.size).toBe(3);
        expect(two.ids.every((id) => two.c.groupOf(id) === undefined)).toBe(true);
    });

    it("keeps a moving unit's image key, and makes it again when its bracket, the configuration or an undo changes it", () => {
        const {c, ids, bracket} = group();
        const key = (id: string) => militaryImageKey(c.get(id)!);
        const grouped = key(ids[1]!);
        // A move keeps the properties object and the key.
        const props = c.get(ids[1]!)!.properties.military;
        c.setPoints(bracket, [[1, 1]]);
        expect(c.get(ids[1]!)!.properties.military).toBe(props);
        expect(key(ids[1]!)).toBe(grouped);
        // Out of the bracket: drawn alone, another picture.
        const saved = c.toGeoJSON();
        const undoTo = c.get(ids[1]!)!;
        c.ungroup(bracket);
        const alone = key(ids[1]!);
        expect(alone).not.toBe(grouped);
        // The same properties object brought back into another arrangement is keyed for that arrangement.
        c.load(saved, {replace: true});
        expect(militaryImageKey(undoTo)).not.toBe(alone);
        const before = getMilitaryConfig();
        configureMilitarySymbols({symbolPx: before.symbolPx + 10});
        try {
            expect(key(ids[0]!)).not.toBe(grouped);
        } finally {
            configureMilitarySymbols(before);
        }
    });

    it('is saved and opened with its units, their ids renamed together', () => {
        const {c} = group();
        const copy = new MilitaryCollection();
        add(copy, '121100');
        // The same file twice: the second load's ids are taken and renamed.
        copy.load(c.toGeoJSON());
        copy.load(c.toGeoJSON());
        const brackets = copy.list().filter((f) => f.properties.military.name === UNITS_AT_LOCATION);
        expect(brackets).toHaveLength(2);
        for (const b of brackets) for (const m of b.properties.military.members!) expect(copy.groupOf(m)).toBe(String(b.id));
    });
});

describe('map text and stacking settings', () => {
    afterEach(() => configureMilitarySymbols({display: {}, halo: 'rgba(255, 255, 255, 0.9)', stackUnits: true}));
    const unit = (entity: string, T?: string) => ({name: `1303100015${entity}00000000000000`, ...(T ? {amplifiers: {T}} : {})});

    it("draws the text halo in the display options' textHaloColor when given", () => {
        const f: MilitaryFeature = {type: 'Feature', id: 'h', geometry: {type: 'Point', coordinates: [0, 0]}, properties: {military: unit('121100', 'A CO')}};
        const halo = () => MILITARY_PAINTER.paint(f, {resolution: 1}).find((p) => p.text && p.text.text === 'A CO')!.text!.haloColor;
        expect(halo()).toBe('rgba(255, 255, 255, 0.9)');
        configureMilitarySymbols({display: {textHaloColor: '#fff7d6'}});
        expect(halo()).toBe('#fff7d6');
    });

    it('draws each unit of a bracket alone, and no bracket, when not stacking', () => {
        const c = new MilitaryCollection();
        const ids = ['161100', '161300'].map((e) => c.add({type: 'Feature', geometry: {type: 'Point', coordinates: [0, 0]}, properties: {military: unit(e)}}));
        const bracket = c.groupAtLocation(ids)!;
        expect(MILITARY_PAINTER.drawnOffset!(c.get(ids[1]!)!, 1)).not.toBeNull();
        configureMilitarySymbols({stackUnits: false});
        expect(MILITARY_PAINTER.drawnOffset!(c.get(ids[1]!)!, 1)).toBeNull();
        expect(MILITARY_PAINTER.paint(c.get(bracket)!, {resolution: 1})).toEqual([]);
        expect(MILITARY_PAINTER.pickBox!(c.get(bracket)!, 1)).toEqual({x: 0, y: 0, width: 0, height: 0});
        // Kept: stacking again draws the bracket.
        expect(c.groupOf(ids[0]!)).toBe(bracket);
        configureMilitarySymbols({stackUnits: true});
        expect(MILITARY_PAINTER.paint(c.get(bracket)!, {resolution: 1}).length).toBeGreaterThan(0);
    });
});
