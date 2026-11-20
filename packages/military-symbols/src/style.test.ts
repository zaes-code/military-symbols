import {renderSymbol} from '@zaes/military-symbols';

const ARMOR = '130310001612110000000000000000';

describe('a house style', () => {
    it('fills the frame with a chosen color, translucent, lines in the identity color', () => {
        const r = renderSymbol(ARMOR, {fillColor: '#3b82f6', fillOpacity: 0.2, frameColor: '#3b82f6', iconColor: '#3b82f6'});
        expect(r.svg).toContain('fill="#3b82f6" fill-opacity="0.2"');
        expect(r.svg).not.toContain('rgb(128,224,255)');
        expect(r.svg).not.toMatch(/stroke="#000000"/);
    });

    it('draws every line heavier, leaves text alone, and grows the picture to hold the heavier frame', () => {
        const plain = renderSymbol(ARMOR, {amplifiers: {T: 'A1'}, textHalo: 2});
        const heavy = renderSymbol(ARMOR, {amplifiers: {T: 'A1'}, textHalo: 2, lineWeight: 1.5});
        const widths = (svg: string) => [...svg.matchAll(/<(?!text)[a-z]+[^>]*stroke-width="([\d.]+)"/g)].map((m) => Number(m[1]));
        expect(widths(heavy.svg)).toEqual(widths(plain.svg).map((w) => Math.round(w * 1.5 * 100) / 100));
        const halos = (svg: string) => [...svg.matchAll(/<text[^>]*stroke-width="([\d.]+)"/g)].map((m) => m[1]);
        expect(halos(heavy.svg)).toEqual(halos(plain.svg));
        expect(heavy.width).toBeGreaterThan(plain.width);
    });
});

describe('text halos', () => {
    it('are all drawn before any text, so no halo covers the row above', () => {
        const r = renderSymbol(ARMOR, {amplifiers: {T: 'A1', W: '111100ZNOV2026', X: '2500FTAMSL', V: 'M1A2', G: 'BLOCK', H: 'FUEL'}, textHalo: 3});
        const halos = [...r.svg.matchAll(/<text[^>]*data-text-halo="true"/g)].map((m) => m.index!);
        const texts = [...r.svg.matchAll(/<text[^>]*fill="#000000" stroke="none"/g)].map((m) => m.index!);
        expect(halos.length).toBe(texts.length);
        expect(halos.length).toBeGreaterThan(4);
        expect(Math.max(...halos)).toBeLessThan(Math.min(...texts));
    });
});
