import {afterEach, describe, expect, it} from 'vitest';
import {formatNumericSidc} from '@zaes/sidc';
import {clearExtensions, registerIcons} from './extensions.js';
import {renderSymbol, type SymbolOptions} from './render.js';
import {svgBounds} from './svgBounds.js';

const code = (entityCode: string, extra: Record<string, string> = {}) => formatNumericSidc({version: '15', standardIdentity: '3', symbolSet: '10', entityCode, ...extra});
const CUSTOMS = code('200300');
const INFANTRY = code('121100');

/** The icon's drawn width, with the frame and fill off so the icon is all there is. */
const iconWidth = (sidc: string, options: SymbolOptions = {}) => {
    const r = renderSymbol(sidc, {frame: false, fill: false, ...options});
    return svgBounds(r.svg.replace(/^<svg[^>]*>|<\/svg>$/g, ''))![2];
};

afterEach(() => clearExtensions());

describe('iconScale', () => {
    it('draws the standard size by default, and that many times it when asked', () => {
        const standard = iconWidth(CUSTOMS);
        expect(renderSymbol(CUSTOMS, {iconScale: 1.5}).problems).toEqual([]);
        expect(iconWidth(CUSTOMS, {iconScale: 1.5}) / standard).toBeCloseTo(1.5, 1);
        expect(iconWidth(CUSTOMS, {iconScale: 1})).toBeCloseTo(standard, 5);
    });

    it("reduces a size the octagon cannot take, and says so; 'fit' takes all the room silently", () => {
        const fit = iconWidth(CUSTOMS, {iconScale: 'fit'});
        const r = renderSymbol(CUSTOMS, {iconScale: 5});
        expect(r.problems.join()).toMatch(/iconScale 5 reduced to [\d.]+ to stay within the bounding octagon/);
        expect(iconWidth(CUSTOMS, {iconScale: 5})).toBeCloseTo(fit, 3);
        expect(renderSymbol(CUSTOMS, {iconScale: 'fit'}).problems).toEqual([]);
        expect(fit / iconWidth(CUSTOMS)).toBeGreaterThan(1.5);
        // An icon as wide as the octagon allows has no room to grow.
        expect(renderSymbol(code('200400'), {iconScale: 1.2}).problems.join()).toMatch(/iconScale 1.2 not applied: the icon already reaches the bounding octagon/);
    });

    it('keeps enlargeIcons as iconScale fit', () => {
        expect(renderSymbol(CUSTOMS, {enlargeIcons: true}).svg).toBe(renderSymbol(CUSTOMS, {iconScale: 'fit'}).svg);
        expect(renderSymbol(CUSTOMS, {enlargeIcons: true, iconScale: 1}).svg).toBe(renderSymbol(CUSTOMS).svg);
    });

    it('refuses a size under the standard, and draws the standard', () => {
        for (const iconScale of [0.5, 0, -1, Number.NaN]) {
            const r = renderSymbol(CUSTOMS, {iconScale});
            expect(r.problems.join()).toMatch(/is not 1 or more, or 'fit': drawn at the standard size/);
            expect(r.svg).toBe(renderSymbol(CUSTOMS).svg);
        }
    });

    it('leaves an icon drawn to its frame at its size, saying so for a number', () => {
        expect(renderSymbol(INFANTRY, {iconScale: 1.5}).svg).toBe(renderSymbol(INFANTRY).svg);
        expect(renderSymbol(INFANTRY, {iconScale: 1.5}).problems.join()).toMatch(/Infantry is drawn to its frame and keeps its standard size/);
        expect(renderSymbol(INFANTRY, {iconScale: 'fit'}).problems).toEqual([]);
    });

    it('is not applied with both sector modifiers shown (5.3.1.2), and leaves room for one', () => {
        const both = code('200300', {sector1: '01', sector2: '01'});
        expect(renderSymbol(both, {iconScale: 1.3}).problems.join()).toMatch(/not applied: both sector modifiers are shown/);
        const one = code('200300', {sector1: '01'});
        const r = renderSymbol(one, {iconScale: 'fit'});
        expect(r.problems).toEqual([]);
        expect(iconWidth(one, {iconScale: 'fit', modifiers: false})).toBeGreaterThan(iconWidth(one, {iconScale: 'fit'}) - 0.001);
    });
});

describe('iconScale for one code (style.iconScale)', () => {
    it('replaces the display option for that code alone, global or not', () => {
        registerIcons([{set: '10', entity: '200300', override: true, style: {iconScale: 1.6}}], {name: 'sizes'});
        const r = renderSymbol(CUSTOMS);
        expect(r.extensions).toEqual(['style:10 200300 (sizes)']);
        expect(r.problems).toEqual([]);
        expect(r.svg).toBe(renderSymbol(CUSTOMS, {iconScale: 1.6}).svg);
        // The global size does not change it, and other codes follow the global size.
        expect(renderSymbol(CUSTOMS, {iconScale: 1.2}).svg).toBe(r.svg);
        const other = code('200500');
        expect(iconWidth(other, {iconScale: 1.2}) / iconWidth(other)).toBeCloseTo(1.2, 1);
        // Monochrome still takes it, as it does the line weight.
        expect(iconWidth(CUSTOMS, {monochrome: '#000000'})).toBeCloseTo(iconWidth(CUSTOMS), 3);
    });

    it('refuses a size under the standard, and a code whose icon is drawn to its frame', () => {
        expect(() => registerIcons([{set: '10', entity: '200300', override: true, style: {iconScale: 0.8}}])).toThrow(/style.iconScale must be 1 or more, or 'fit'/);
        expect(() => registerIcons([{set: '10', entity: '121100', override: true, style: {iconScale: 1.4}}])).toThrow(/Infantry is (not a main icon|drawn to its frame)/);
    });
});
