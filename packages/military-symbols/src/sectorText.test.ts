import {formatNumericSidc, type NumericSidcFields} from '@zaes/sidc';
import {listSectorModifiers} from '@zaes/sidc/catalog';
import {renderSymbol} from '@zaes/military-symbols';

const code = (fields: Partial<NumericSidcFields>) => formatNumericSidc({standardIdentity: '3', symbolSet: '10', entityCode: '130300', ...fields});
const texts = (svg: string) => [...svg.matchAll(/<text\b([^>]*)>([^<]*)<\/text>/g)].map(([, a, word]) => ({word, size: Number(/font-size="([^"]*)"/.exec(a)?.[1]), x: Number(/\sx="([^"]*)"/.exec(a)?.[1]), y: Number(/\sy="([^"]*)"/.exec(a)?.[1])}));

// The medical modifiers the standard sets beside the main icon ("Modifier is offset so that the
// modifier is not compromised by the main sector icon").
const OFFSET = ['1-42', '1-43', '1-44', '1-45', '2-05', '2-18', '2-32', '2-34', '2-39', '2-50'];

describe('sector text', () => {
    it('letters every word of a sector alike by default: one size, one baseline, centered', () => {
        for (const sector of [1, 2] as const) {
            const words = listSectorModifiers('10', sector)
                .filter(m => !OFFSET.includes(`${sector}-${m.code}`))
                .flatMap(m => texts(renderSymbol(code({[`sector${sector}`]: m.code})).svg));
            expect(words.length).toBeGreaterThan(30);
            expect(new Set(words.map(t => t.y))).toEqual(new Set([sector === 1 ? 343.5 : 493.5]));
            expect(new Set(words.map(t => t.x))).toEqual(new Set([305]));
            expect(Math.max(...words.map(t => t.size))).toBe(60);
            // Only a word too long for its sector is drawn smaller.
            for (const t of words) if (t.size < 60) expect(t.word.length).toBeGreaterThanOrEqual(4);
        }
    });

    it("letters them as the standard's plates do with sectorText 'plate'", () => {
        const plate = texts(renderSymbol(code({sector1: '04'}), {sectorText: 'plate'}).svg);
        expect(plate).toEqual([{word: 'B', size: 85, x: 305, y: 343.6}]);
        expect(texts(renderSymbol(code({sector1: '04'})).svg)).toEqual([{word: 'B', size: 60, x: 305, y: 343.5}]);
        const csar = texts(renderSymbol(code({sector2: '57'}), {sectorText: 'plate'}).svg)[0];
        expect(csar.size).not.toBe(60);
    });

    it('keeps the plate lettering of a word the standard offsets beside the main icon', () => {
        for (const k of OFFSET) {
            const [sector, c] = k.split('-');
            const fields = {[`sector${sector}`]: c};
            const [word] = texts(renderSymbol(code(fields)).svg);
            expect(word.x).toBeGreaterThan(330);
            expect(renderSymbol(code(fields)).svg).toBe(renderSymbol(code(fields), {sectorText: 'plate'}).svg);
        }
    });

    it('leaves the vertical sectors of sea subsurface and missiles as drawn', () => {
        for (const set of ['02', '06']) {
            const m = listSectorModifiers(set, 2).find(x => x.code === '04' || x.code === '02')!;
            const fields = {symbolSet: set, entityCode: '000000', sector2: m.code};
            expect(renderSymbol(code(fields)).svg).toBe(renderSymbol(code(fields), {sectorText: 'plate'}).svg);
        }
    });

    it("leaves an icon's own words as its plate letters them", () => {
        for (const entityCode of ['110304', '180100']) {
            const sidc = code({symbolSet: '40', entityCode});
            expect(renderSymbol(sidc).svg).toBe(renderSymbol(sidc, {sectorText: 'plate'}).svg);
        }
    });
});

describe('sector drawings and the frame', () => {
    const draw = (fields: Partial<NumericSidcFields>, options = {}) => renderSymbol(code({symbolSet: '60', entityCode: '000000', ...fields}), options).svg;

    it('moves a graphic modifier that crowds the Friend frame inward, and only with the template', () => {
        // Cyberspace's Cloud and Advanced Persistent Threat touch the Friend frame as their plates place them.
        for (const fields of [{sector1: '12'}, {sector2: '06'}]) {
            expect(draw(fields)).not.toBe(draw(fields, {sectorText: 'plate'}));
            expect(draw(fields)).toMatch(/<g transform="translate\([\d.-]+ [\d.-]+\)( scale\([\d.]+\))?">/);
        }
        // One already clear stays where its plate puts it.
        expect(draw({sector1: '01'})).toBe(draw({sector1: '01'}, {sectorText: 'plate'}));
    });
});

describe('drawings corrected from their plates', () => {
    const svgOf = (fields: Partial<NumericSidcFields>, identity = '3') => renderSymbol(code({standardIdentity: identity, ...fields}), {frame: false, fill: false}).svg;

    it('sets a supply class word the same height above its line in every frame', () => {
        const gap = (identity: string) => {
            const svg = svgOf({entityCode: '162100'}, identity);
            const line = /<line\b[^>]*y1="([\d.]+)"[^>]*y2="([\d.]+)"/.exec(svg)!;
            const text = /<text\b[^>]*\sy="([\d.]+)"/.exec(svg)!;
            return Math.round((Number(line[1]) + Number(line[2])) / 2 - Number(text[1]));
        };
        expect(new Set(['1', '3', '4', '6'].map(gap)).size).toBe(1);
    });

    it("puts the dollar sign's bar through its S", () => {
        const svg = svgOf({symbolSet: '20', entityCode: '120206'});
        expect(/<line\b[^>]*x1="([\d.]+)"/.exec(svg)![1]).toBe('305');
    });
});

describe('common sector modifiers coded 00', () => {
    it('draws common modifier 100 in either sector, where its code 00 is a modifier and not Unspecified', () => {
        for (const sector of [1, 2] as const) {
            const fields = {entityCode: '000000', [`sector${sector}Identifier`]: '1', [`sector${sector}`]: '00'};
            const r = renderSymbol(code(fields), {frame: false});
            expect(r.problems).toEqual([]);
            expect(r.svg.replace(/<svg[^>]*>/, '')).toMatch(/<(path|line|polygon|polyline|circle|ellipse|rect|text)\b/);
        }
        // In a set's own table 00 is Unspecified: nothing drawn.
        expect(renderSymbol(code({entityCode: '000000', sector1: '00'}), {frame: false}).svg).toBe(renderSymbol(code({entityCode: '000000'}), {frame: false}).svg);
    });
});
