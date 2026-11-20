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

    it('survives its target being replaced in place (removed and added again with the same id)', async () => {
        const c = pair();
        const bomber = c.get('bomber')!;
        c.remove('bomber');
        c.add({...bomber, geometry: {type: 'Point', coordinates: [-116.5, 35.25]}});
        await tick();
        expect(ak(c, 'viper')).toMatchObject({target: 'bomber', to: [-116.5, 35.25]});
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
