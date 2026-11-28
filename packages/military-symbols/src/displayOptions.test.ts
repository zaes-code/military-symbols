import {describe, expect, it} from 'vitest';
import {renderSymbol, renderSymbolGroup, symbolElement} from '@zaes/military-symbols';
import {use2525B} from '@zaes/military-symbols/2525b';

const INFANTRY = '130310000012110000000000000000';
const ARMOR = '130310000012050000000000000000';
const HQ = '130310020012110000000000000000';
const FIELDS = {T: 'A/1-30', H: 'REMARKS', G: 'STAFF', M: '3/16IN', W: '011800ZJAN26', V: 'M1A2'};

const sizes = (svg: string) => [...svg.matchAll(/font-size="([\d.]+)"/g)].map((m) => Number(m[1]));

describe('textScale', () => {
    it('sizes the amplifier text and keeps the standard size by default', () => {
        const base = renderSymbol(INFANTRY, {amplifiers: FIELDS});
        const big = renderSymbol(INFANTRY, {amplifiers: FIELDS, textScale: 1.5});
        expect(Math.max(...sizes(big.svg))).toBeCloseTo(Math.max(...sizes(base.svg)) * 1.5);
        expect(big.width).toBeGreaterThan(base.width);
        expect(big.problems).toEqual(base.problems);
    });

    it('keeps to 0.5-2', () => {
        const base = Math.max(...sizes(renderSymbol(INFANTRY, {amplifiers: FIELDS}).svg));
        expect(Math.max(...sizes(renderSymbol(INFANTRY, {amplifiers: FIELDS, textScale: 9}).svg))).toBeCloseTo(base * 2);
        expect(Math.max(...sizes(renderSymbol(INFANTRY, {amplifiers: FIELDS, textScale: 0.1}).svg))).toBeCloseTo(base * 0.5);
    });
});

describe('textBackdrop', () => {
    it('puts one box behind each column of text, under everything', () => {
        const svg = renderSymbol(INFANTRY, {amplifiers: FIELDS, textBackdrop: true}).svg;
        const boxes = svg.match(/data-text-backdrop/g) ?? [];
        expect(boxes).toHaveLength(2);
        expect(svg.indexOf('data-text-backdrop')).toBeLessThan(svg.indexOf('<text'));
        expect(svg).toContain('fill="#ffffff" fill-opacity="0.85"');
    });

    it('takes its own color, opacity and border, and black on a dark background', () => {
        const own = renderSymbol(INFANTRY, {amplifiers: {T: 'A'}, textBackdrop: {color: '#ffeeaa', opacity: 1, borderColor: '#333333'}}).svg;
        expect(own).toMatch(/fill="#ffeeaa" stroke="#333333"[^>]*data-text-backdrop/);
        expect(renderSymbol(INFANTRY, {amplifiers: {T: 'A'}, textBackdrop: true, darkBackground: true}).svg).toMatch(/fill="#000000" fill-opacity="0.85"[^>]*data-text-backdrop/);
    });

    it('takes a color and border per standard identity, as textColor does', () => {
        const look = {color: {friend: '#ddeeff', hostile: '#ffdddd'}, borderColor: {hostile: '#990000'}};
        const friend = renderSymbol(INFANTRY, {amplifiers: {T: 'A'}, textBackdrop: look}).svg;
        const hostile = renderSymbol('130610000012110000000000000000', {amplifiers: {T: 'A'}, textBackdrop: look}).svg;
        expect(friend).toMatch(/fill="#ddeeff" fill-opacity="0.85" data-text-backdrop/);
        expect(hostile).toMatch(/fill="#ffdddd" fill-opacity="0.85" stroke="#990000"[^>]*data-text-backdrop/);
    });

    it('writes its colors safely, however deep they are given', () => {
        const svg = renderSymbol(INFANTRY, {amplifiers: {T: 'A'}, textBackdrop: {color: {friend: 'red" onload="x'}}}).svg;
        expect(svg).not.toContain('onload="');
    });

    it('draws nothing without text outside the frame', () => {
        expect(renderSymbol(INFANTRY, {textBackdrop: true}).svg).not.toContain('data-text-backdrop');
        expect(renderSymbol(INFANTRY, {amplifiers: {AA: 'MAIN'}, textBackdrop: true}).svg).not.toContain('data-text-backdrop');
    });
});

describe('centerOnAnchor', () => {
    it('makes a square picture with the anchor at its middle', () => {
        for (const code of [INFANTRY, HQ]) {
            const r = renderSymbol(code, {amplifiers: FIELDS, centerOnAnchor: true});
            expect(r.width).toBeCloseTo(r.height, 0);
            expect(r.anchor.x).toBeCloseTo(r.width / 2, 0);
            expect(r.anchor.y).toBeCloseTo(r.height / 2, 0);
        }
    });
});

describe('renderSymbolGroup', () => {
    it('stacks the symbols in a bracket, its line ending at the location', () => {
        const g = renderSymbolGroup([INFANTRY, ARMOR, INFANTRY], {size: 40});
        expect(g.members).toHaveLength(3);
        expect(g.anchor).toEqual({x: 0, y: g.height / 2});
        expect(g.height).toBeGreaterThan(g.members.reduce((h, m) => h + m.height, 0));
        expect(g.svg.match(/<g transform=/g)).toHaveLength(3);
        expect(g.problems).toEqual([]);
    });

    it('makes a square round its location with centerOnAnchor', () => {
        const g = renderSymbolGroup([INFANTRY, ARMOR, INFANTRY], {centerOnAnchor: true});
        expect(g.width).toBeCloseTo(g.height, 1);
        expect(g.anchor.x).toBeCloseTo(g.width / 2, 1);
        expect(g.anchor.y).toBeCloseTo(g.height / 2, 1);
    });

    it("draws a member's letter code in its own letter standard", () => {
        use2525B();
        // A space frame: 2525B draws it as the air dome, 2525C with a black top.
        const code = 'SFPPS----------';
        const own = renderSymbolGroup([INFANTRY, {sidc: code, letterStandard: '2525B'}]);
        expect(own.members[1]!.svg).toBe(renderSymbol(code, {letterStandard: '2525B'}).svg);
        expect(own.members[1]!.svg).not.toBe(renderSymbol(code).svg);
    });

    it('writes its bracket color safely', () => {
        const g = renderSymbolGroup([INFANTRY, ARMOR], {monochrome: 'red" onload="x'});
        expect(g.svg).not.toContain('onload="');
    });

    it('says when a headquarters is grouped, and names each symbol a problem belongs to', () => {
        const g = renderSymbolGroup([INFANTRY, HQ, 'nonsense']);
        expect(g.problems.some((p) => p.startsWith('symbol 2') && p.includes('headquarters'))).toBe(true);
        expect(g.problems.some((p) => p.startsWith('symbol 3 (nonsense)'))).toBe(true);
    });
});

describe('symbolElement', () => {
    it('needs a document', () => {
        expect(() => symbolElement(INFANTRY, {}, undefined)).toThrow(/document/);
    });
});
