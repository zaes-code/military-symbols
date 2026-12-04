import {formatNumericSidc} from '@zaes/sidc';
import {MILITARY_PAINTER, MilitaryCollection, toMercator, type MilitaryFeature} from '@zaes/military-symbols/map';
import {MilitarySymbolsHistory} from '@zaes/military-symbols/editor';

const FIGHTER = formatNumericSidc({standardIdentity: '3', symbolSet: '01', entityCode: '110104'});
const BOMBER = formatNumericSidc({standardIdentity: '5', symbolSet: '01', entityCode: '110103'});
const HQ = formatNumericSidc({standardIdentity: '3', symbolSet: '10', hqTfDummy: '2', entityCode: '121100'});

const feature = (id: string, name: string, at: [number, number], ak?: object): MilitaryFeature =>
    ({type: 'Feature', id, geometry: {type: 'Point', coordinates: at}, properties: {military: {name, ...(ak ? {amplifiers: {AK: ak}} : {})}}}) as MilitaryFeature;
const ak = (c: MilitaryCollection, id: string) => c.get(id)?.properties.military.amplifiers?.AK;
const tick = () => new Promise((r) => setTimeout(r, 0));

function pair(): MilitaryCollection {
    const c = new MilitaryCollection();
    c.add(feature('bomber', BOMBER, [-116.52, 35.22]));
    c.add(feature('viper', FIGHTER, [-116.42, 35.18], {to: [0, 0], target: 'bomber', color: '#0072CE'}));
    return c;
}

describe('a linked pairing line (AK target)', () => {
    it('ends on its target, and follows it as it moves', () => {
        const c = pair();
        expect(ak(c, 'viper')).toEqual({to: [-116.52, 35.22], target: 'bomber', color: '#0072CE'});
        c.setPoints('bomber', [[-116.6, 35.3]]);
        expect(ak(c, 'viper')?.to).toEqual([-116.6, 35.3]);
        // Moving the line's own symbol leaves its far end where the target is.
        c.setPoints('viper', [[-116.4, 35.1]]);
        expect(ak(c, 'viper')?.to).toEqual([-116.6, 35.3]);
    });

    it('moves back with undo and forward with redo, in the same step as the move', () => {
        const c = pair();
        const history = new MilitarySymbolsHistory(c);
        c.setPoints('bomber', [[-116.6, 35.3]]);
        history.checkpoint();
        history.undo();
        expect(ak(c, 'viper')?.to).toEqual([-116.52, 35.22]);
        history.redo();
        expect(ak(c, 'viper')?.to).toEqual([-116.6, 35.3]);
    });

    it('keeps its last position and loses the link when the target is removed; undo brings both back', async () => {
        const c = pair();
        const history = new MilitarySymbolsHistory(c);
        c.remove('bomber');
        await tick();
        expect(ak(c, 'viper')).toEqual({to: [-116.52, 35.22], color: '#0072CE'});
        history.checkpoint();
        history.undo();
        expect(ak(c, 'viper')?.target).toBe('bomber');
    });

    it('survives its target being replaced in place (replace)', () => {
        const c = pair();
        const bomber = c.get('bomber')!;
        c.replace('bomber', {...bomber, geometry: {type: 'Point', coordinates: [-116.5, 35.25]}});
        expect(ak(c, 'viper')).toMatchObject({target: 'bomber', to: [-116.5, 35.25]});
    });

    it('is cut at once when its target is removed, so an undo step taken then restores it whole', () => {
        const c = pair();
        const history = new MilitarySymbolsHistory(c);
        history.checkpoint();
        c.remove('bomber');
        // The editor commits, and the page checkpoints, in the same task as the removal.
        history.checkpoint();
        expect(ak(c, 'viper')?.target).toBeUndefined();
        history.undo();
        expect(c.has('bomber')).toBe(true);
        expect(ak(c, 'viper')?.target).toBe('bomber');
    });

    it('may not pair a symbol with itself', () => {
        const c = new MilitaryCollection();
        c.add(feature('viper', FIGHTER, [-116.42, 35.18], {to: [-116.42, 35.18], target: 'viper'}));
        expect(ak(c, 'viper')?.target).toBeUndefined();
    });

    it('follows ids a load renames because they are taken', () => {
        const c = pair();
        const file = {
            type: 'FeatureCollection',
            features: [feature('bomber', BOMBER, [-116.3, 35.4]), feature('viper', FIGHTER, [-116.2, 35.4], {to: [0, 0], target: 'bomber'})],
        };
        const {loaded} = c.load(file);
        const [bomber2, viper2] = loaded;
        expect(bomber2).not.toBe('bomber');
        expect(ak(c, viper2)).toMatchObject({target: bomber2, to: [-116.3, 35.4]});
        // The symbols already there keep their own link.
        expect(ak(c, 'viper')?.target).toBe('bomber');
    });

    it('is drawn to the target frame center, above the location of a headquarters', () => {
        const c = new MilitaryCollection();
        c.add(feature('hq', HQ, [-116.6, 35.3]));
        c.add(feature('viper', FIGHTER, [-116.42, 35.18], {to: [-116.6, 35.3], target: 'hq'}));
        const resolution = 20;
        const paints = MILITARY_PAINTER.underlay!(c.get('viper')!, {resolution} as never);
        const line = paints.find((p) => p.geometry.type === 'LineString')!;
        const end = (line.geometry as {coordinates: number[][]}).coordinates[1];
        const anchor = toMercator([-116.6, 35.3]);
        // The staff hangs from the frame's left edge: the frame's center is right of the location and above it.
        expect(end[0]).toBeGreaterThan(anchor[0] + 10 * resolution);
        expect(end[1]).toBeGreaterThan(anchor[1] + 10 * resolution);
    });
});

describe('a pairing line under symbols drawn off the ground (leader lines, a track at its altitude)', () => {
    it('runs from location to location, where the leader or drop lines meet the ground', () => {
        const c = new MilitaryCollection();
        c.add(feature('hq', HQ, [-116.6, 35.28], {to: [0, 0], target: 'bomber'}));
        c.add(feature('bomber', HQ, [-116.57, 35.28]));
        for (const resolution of [1, 10, 100]) {
            const line = MILITARY_PAINTER.underlay!(c.get('hq')!, {resolution, lifted: true}).find((p) => p.geometry.type === 'LineString')!;
            const [from, to] = line.geometry.coordinates as number[][];
            const [a, b] = [toMercator([-116.6, 35.28]), toMercator([-116.57, 35.28])];
            expect(from[0]).toBeCloseTo(a[0], 6);
            expect(from[1]).toBeCloseTo(a[1], 6);
            expect(to[0]).toBeCloseTo(b[0], 6);
            expect(to[1]).toBeCloseTo(b[1], 6);
        }
    });

    it('still runs frame to frame on a flat map', () => {
        const c = new MilitaryCollection();
        c.add(feature('hq', HQ, [-116.6, 35.28], {to: [0, 0], target: 'bomber'}));
        c.add(feature('bomber', HQ, [-116.57, 35.28]));
        const line = MILITARY_PAINTER.underlay!(c.get('hq')!, {resolution: 10}).find((p) => p.geometry.type === 'LineString')!;
        const [from] = line.geometry.coordinates as number[][];
        // A headquarters' frame stands a staff's length above its location.
        expect(from[1]).toBeGreaterThan(toMercator([-116.6, 35.28])[1] + 100);
    });
});
