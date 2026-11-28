import {formatNumericSidc} from '@zaes/sidc';
import {renderSymbol} from '@zaes/military-symbols';
import {use2525D} from '@zaes/military-symbols/2525d';
import {
    MILITARY_PAINTER,
    MILITARY_SCHEMA,
    MilitaryCollection,
    configureMilitarySymbols,
    isMilitarySidc,
    militaryGlyph,
    militaryImage,
    militaryImageKey,
    toMercator,
    type MilitaryFeature,
} from '@zaes/military-symbols/map';

const FIGHTER = formatNumericSidc({standardIdentity: '3', symbolSet: '01', entityCode: '110104'});
const BOMBER = formatNumericSidc({standardIdentity: '5', symbolSet: '01', entityCode: '110103'});
const INFANTRY = formatNumericSidc({standardIdentity: '3', symbolSet: '10', entityCode: '121100'});

const feature = (id: string, name: string, at: [number, number], amplifiers?: object): MilitaryFeature =>
    ({type: 'Feature', id, geometry: {type: 'Point', coordinates: at}, properties: {military: {name, ...(amplifiers ? {amplifiers} : {})}}}) as MilitaryFeature;

afterEach(() => configureMilitarySymbols({display: {}, amplifiers: true}));

describe('map family edge cases', () => {
    it('ends a pairing line on a symbol of its own collection when two hold the same ids', () => {
        const a = new MilitaryCollection();
        a.add(feature('bomber', BOMBER, [10, 0]));
        a.add(feature('viper', FIGHTER, [11, 0], {AK: {to: [0, 0], target: 'bomber'}}));
        const b = new MilitaryCollection();
        b.add(feature('bomber', BOMBER, [-50, 0]));
        const resolution = 10;
        const end = () => {
            const line = MILITARY_PAINTER.underlay!(a.get('viper')!, {resolution} as never).find((p) => p.geometry.type === 'LineString')!;
            return (line.geometry as {coordinates: number[][]}).coordinates[1];
        };
        // Within a symbol's size of A's bomber, nowhere near B's.
        expect(Math.abs(end()[0] - toMercator([10, 0])[0])).toBeLessThan(100 * resolution);
        b.remove('bomber');
        expect(Math.abs(end()[0] - toMercator([10, 0])[0])).toBeLessThan(100 * resolution);
    });

    it('reads a direction and a speed leader saved as text', () => {
        const clean = MILITARY_SCHEMA.clean!({name: INFANTRY, amplifiers: {Q: '45', AJ: {direction: '90', length: '30'}} as never});
        expect(clean.amplifiers).toEqual({Q: 45, AJ: {direction: 90, length: 30}});
        expect(MILITARY_SCHEMA.clean!({name: INFANTRY, amplifiers: {Q: 'north'} as never}).amplifiers).toBeUndefined();
    });

    it('carries a translucent fill onto the map', () => {
        configureMilitarySymbols({display: {fillOpacity: 0.35}});
        const parts = militaryGlyph({name: INFANTRY}).parts as unknown as {fill?: string}[];
        expect(parts.some((p) => /^rgba\(\d+, \d+, \d+, 0\.35\)$/.test(p.fill ?? ''))).toBe(true);
    });

    it('gives symbols that look alike one image when amplifiers are hidden', () => {
        configureMilitarySymbols({amplifiers: false});
        const one = militaryImageKey(feature('1', INFANTRY, [0, 0], {T: 'ALPHA'}));
        const two = militaryImageKey(feature('2', INFANTRY, [0, 0], {T: 'BRAVO'}));
        expect(one).toBe(two);
        configureMilitarySymbols({amplifiers: true});
        expect(militaryImageKey(feature('1', INFANTRY, [0, 0], {T: 'ALPHA'}))).not.toBe(militaryImageKey(feature('2', INFANTRY, [0, 0], {T: 'BRAVO'})));
    });

    it('gives pictures for Leaflet and ArcGIS the configured text halo', () => {
        const image = militaryImage({name: INFANTRY, amplifiers: {T: 'ALPHA'}})!;
        expect(image.svg).toContain('data-text-halo');
    });

    it('draws again, on maps too, once 2525D is loaded, and takes codes only 2525D defines', () => {
        const d = '10031000001211000000';
        const before = militaryGlyph({name: d});
        expect(isMilitarySidc('10035100001101000000')).toBe(false);
        use2525D();
        expect(militaryGlyph({name: d})).not.toBe(before);
        expect(isMilitarySidc('10035100001101000000')).toBe(true);
        expect(isMilitarySidc('10031000009999990000')).toBe(false);
    });
});

describe('renderSymbol options', () => {
    it('writes a quoted font list as valid SVG', () => {
        const r = renderSymbol(INFANTRY, {font: '"Segoe UI", sans-serif', amplifiers: {T: 'ABC'}});
        expect(r.svg).toContain(`font-family="'Segoe UI', sans-serif"`);
        expect(r.svg).not.toMatch(/font-family=""/);
    });

    it('draws a size that is not a positive number at the default, with a problem', () => {
        for (const size of [0, -10, NaN, Infinity]) {
            const r = renderSymbol(INFANTRY, {size});
            expect(r.svg).not.toContain('NaN');
            expect(r.svg).not.toContain('Infinity');
            expect(r.width).toBeGreaterThan(0);
            expect(r.problems.some((p) => p.startsWith('size'))).toBe(true);
        }
    });

    it('leaves out a speed leader of no finite length, with a problem', () => {
        const r = renderSymbol(INFANTRY, {amplifiers: {AJ: {direction: 90, length: Infinity}}});
        expect(r.svg).not.toContain('Infinity');
        expect(r.problems.some((p) => p.startsWith('AJ'))).toBe(true);
    });
});

describe('formatNumericSidc', () => {
    it('refuses a field longer than its positions', () => {
        expect(() => formatNumericSidc({entityCode: '1211000'})).toThrow(/entityCode/);
        expect(formatNumericSidc({entityCode: '121100'})).toHaveLength(30);
    });
});

describe('amplifier columns on the map', () => {
    it('keep each line\'s edge, as the SVG anchors it', async () => {
        const {renderSymbol} = await import('@zaes/military-symbols');
        const {svgToGlyph} = await import('@zaes/military-symbols/map');
        const r = renderSymbol('130310000012110000000000000000', {amplifiers: {T: 'A/1-30', H: 'REMARKS', G: 'STAFF', M: '3/16IN', W: '011800ZJAN26'}});
        const texts = svgToGlyph(r, 1).parts.filter((p): p is Extract<typeof p, {text: string}> => 'text' in p);
        const ends = texts.filter((t) => t.edge?.align === 'end').map((t) => t.edge!.x);
        const starts = texts.filter((t) => t.edge?.align === 'start').map((t) => t.edge!.x);
        expect(ends.length).toBeGreaterThan(1);
        expect(starts.length).toBeGreaterThan(1);
        // One edge per column, whatever each line's letters.
        expect(new Set(ends).size).toBe(1);
        expect(new Set(starts).size).toBe(1);
    });
});
