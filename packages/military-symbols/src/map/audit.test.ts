import {formatNumericSidc} from '@zaes/sidc';
import {MILITARY_PAINTER, MilitaryCollection, UNITS_AT_LOCATION, configureMilitarySymbols, getMilitaryConfig, isMilitarySidc, militaryGroundLines, toMercator, type MilitaryFeature} from '@zaes/military-symbols/map';
import {MilitarySymbolsHistory} from '@zaes/military-symbols/editor';
import {use2525C} from '@zaes/military-symbols/2525c';

const UNIT = formatNumericSidc({standardIdentity: '3', symbolSet: '10', entityCode: '121100'});
const unit = (id: string, at: [number, number] = [0, 0], extra: object = {}): MilitaryFeature =>
    ({type: 'Feature', id, geometry: {type: 'Point', coordinates: at}, properties: {military: {name: UNIT, ...extra}}}) as MilitaryFeature;
const summary = (c: MilitaryCollection) => c.list().map((f) => (f.properties.military.name === UNITS_AT_LOCATION ? `[${f.properties.military.members}]` : String(f.id))).join(' ');

describe('removing a symbol from a bracket', () => {
    it('is undone whole when the history checkpoints right after the removal', () => {
        for (const n of [2, 3]) {
            const c = new MilitaryCollection();
            const history = new MilitarySymbolsHistory(c);
            const ids = ['a', 'b', 'c'].slice(0, n).map((id, i) => c.add(unit(id, [i, i])));
            c.groupAtLocation(ids, {id: 'br'});
            history.checkpoint();
            const before = summary(c);
            c.remove('b');
            history.checkpoint();
            expect(summary(c)).not.toContain('b');
            history.undo();
            expect(summary(c)).toBe(before);
        }
    });

    it('takes one undo to bring back a removed bracket with its units', () => {
        const c = new MilitaryCollection();
        const history = new MilitarySymbolsHistory(c);
        c.groupAtLocation([c.add(unit('a')), c.add(unit('b', [1, 1]))], {id: 'br'});
        history.checkpoint();
        const before = summary(c);
        c.remove('br');
        history.checkpoint();
        expect(c.size).toBe(0);
        history.undo();
        expect(summary(c)).toBe(before);
    });
});

describe('saved properties', () => {
    it('drops AK, AH and AI saved as text, and painting never throws', () => {
        const c = new MilitaryCollection();
        const [id] = c.load(unit('t', [0, 0], {amplifiers: {AK: 'pair', AH: 'x', AI: 'trail', T: 'A'}})).loaded;
        const f = c.get(id!)!;
        expect(f.properties.military.amplifiers).toEqual({T: 'A'});
        expect(() => MILITARY_PAINTER.underlay!(f, {resolution: 1})).not.toThrow();
        expect(() => militaryGroundLines({name: UNIT, amplifiers: {AK: 'pair'} as never}, [0, 0])).not.toThrow();
    });

    it('reads a direction saved as text, drops an array of amplifiers, and says what a feature without properties lacks', () => {
        const c = new MilitaryCollection();
        const [id] = c.load(unit('d', [0, 0], {direction: '45', amplifiers: ['x']})).loaded;
        expect(c.get(id!)!.properties.military).toEqual({name: UNIT, direction: 45});
        expect(() => c.add({type: 'Feature', geometry: {type: 'Point', coordinates: [0, 0]}, properties: {}} as never)).toThrow(/properties\.military/);
    });
});

describe('what the map accepts', () => {
    beforeAll(() => use2525C());
    it('refuses letter codes for lines, areas and METOC, which draw nothing here', () => {
        for (const code of ['GFGPGLP----****', 'GFGPGAA----****', 'WAS-PL----P----']) expect(isMilitarySidc(code)).toBe(false);
        expect(isMilitarySidc('SFGPUCI--------')).toBe(true);
    });
});

describe('brackets and pairing lines', () => {
    it('ends a pairing line on a unit where its bracket draws it', () => {
        const c = new MilitaryCollection();
        for (const id of ['a', 'b', 'c']) c.add(unit(id));
        c.add(unit('src', [0.01, 0.01], {amplifiers: {AK: {to: [0, 0], target: 'c'}}}));
        c.groupAtLocation(['a', 'b', 'c']);
        const off = MILITARY_PAINTER.drawnOffset!(c.get('c')!, 1)!;
        const line = MILITARY_PAINTER.underlay!(c.get('src')!, {resolution: 1})[0]!.geometry!.coordinates as number[][];
        const at = toMercator([0, 0]);
        const end = line[line.length - 1]!;
        // Within the unit's frame (a few pixels of its center), not at the bracket's location.
        expect(Math.hypot(end[0]! - at[0] - off.x, -(end[1]! - at[1]) - off.y)).toBeLessThan(30);
        expect(Math.hypot(end[0]! - at[0], end[1]! - at[1])).toBeGreaterThan(30);
    });

    it('ends it on the location of the bracket instead when configured so', () => {
        const c = new MilitaryCollection();
        for (const id of ['a', 'b', 'c']) c.add(unit(id));
        c.add(unit('src', [0.01, 0.01], {amplifiers: {AK: {to: [0, 0], target: 'c'}}}));
        c.groupAtLocation(['a', 'b', 'c']);
        configureMilitarySymbols({pairingToGroup: 'location'});
        try {
            const line = MILITARY_PAINTER.underlay!(c.get('src')!, {resolution: 1})[0]!.geometry!.coordinates as number[][];
            const end = line[line.length - 1]!;
            const at = toMercator([0, 0]);
            expect(Math.hypot(end[0]! - at[0], end[1]! - at[1])).toBeLessThan(1e-6);
        } finally {
            configureMilitarySymbols({pairingToGroup: 'unit'});
        }
        expect(getMilitaryConfig().pairingToGroup).toBe('unit');
    });

    it('opens a file with nested brackets or a unit named twice as the API would make it', () => {
        const c = new MilitaryCollection();
        c.load({
            type: 'FeatureCollection',
            features: [
                unit('u1', [1, 2]),
                unit('u2', [1, 2]),
                unit('u3', [9, 9]),
                {type: 'Feature', id: 'B1', geometry: {type: 'Point', coordinates: [5, 5]}, properties: {military: {name: UNITS_AT_LOCATION, members: ['u1', 'u2']}}},
                {type: 'Feature', id: 'B2', geometry: {type: 'Point', coordinates: [7, 7]}, properties: {military: {name: UNITS_AT_LOCATION, members: ['B1', 'u1', 'u3']}}},
            ],
        });
        expect(c.groupOf('u1')).toBe('B1');
        expect(c.groupOf('B1')).toBeUndefined();
        // B2 is left with one unit: it goes, as any bracket left with one does.
        expect(c.has('B2')).toBe(false);
        for (const u of ['u1', 'u2']) expect((c.get(u)!.geometry as {coordinates: number[]}).coordinates).toEqual([5, 5]);
    });

    it('unlinks a loaded pairing line whose target is not in the file', () => {
        const c = new MilitaryCollection();
        c.load(unit('src', [0, 0], {amplifiers: {AK: {to: [1, 1], target: 'ghost'}}}));
        c.add(unit('ghost', [3, 3]));
        expect(c.get('src')!.properties.military.amplifiers?.AK?.target).toBeUndefined();
    });
});
