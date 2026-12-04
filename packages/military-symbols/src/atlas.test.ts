import {atlasIconOffset, buildSymbolAtlas, deckIconMapping, renderSymbol} from '@zaes/military-symbols';

/** A canvas that only takes its size and ignores drawing; Node has none. */
function fakeCanvas() {
    const noop = () => undefined;
    const ctx = new Proxy({}, {get: () => noop, set: () => true});
    return {width: 0, height: 0, getContext: () => ctx} as unknown as OffscreenCanvas;
}

beforeAll(() => {
    (globalThis as {Path2D?: unknown}).Path2D = class {
        moveTo() {}
        lineTo() {}
        closePath() {}
        rect() {}
        ellipse() {}
    };
});
afterAll(() => {
    delete (globalThis as {Path2D?: unknown}).Path2D;
});

const codes = ['130310001612110000000000000000', '130610001612110000000000000000', '130310021812110000000000000000', '130401000011010300000000000000', '130325000013010000000000000000'];

describe('symbol atlas', () => {
    it('packs each distinct symbol once, without overlap, inside the canvas, anchors where the symbol has them', () => {
        const canvas = fakeCanvas();
        const atlas = buildSymbolAtlas([...codes, codes[0], 'nonsense'], {pixelRatio: 2, padding: 2, maxWidth: 300, canvas});
        expect(Object.keys(atlas.entries).sort()).toEqual([...codes].sort());
        expect(atlas.skipped).toEqual(['nonsense']);
        const boxes = Object.values(atlas.entries);
        for (const [i, a] of boxes.entries()) {
            expect(a.x + a.width).toBeLessThanOrEqual(canvas.width);
            expect(a.y + a.height).toBeLessThanOrEqual(canvas.height);
            for (const b of boxes.slice(i + 1)) {
                const apart = a.x + a.width + 2 <= b.x || b.x + b.width + 2 <= a.x || a.y + a.height + 2 <= b.y || b.y + b.height + 2 <= a.y;
                expect(apart).toBe(true);
            }
        }
        const r = renderSymbol(codes[2]);
        const e = atlas.entries[codes[2]];
        expect([e.width, e.height]).toEqual([Math.ceil(r.width * 2), Math.ceil(r.height * 2)]);
        expect([e.anchorX, e.anchorY]).toEqual([Math.round(r.anchor.x * 2), Math.round(r.anchor.y * 2)]);
        // A headquarters' anchor is below its center: MapLibre's centered icon moves up.
        expect(atlasIconOffset(atlas, codes[2])![1]).toBeLessThan(0);
        expect(deckIconMapping(atlas)[codes[2]]).toMatchObject({x: e.x, y: e.y, anchorX: e.anchorX, anchorY: e.anchorY, mask: false});
    });
});

describe('atlas limits', () => {
    const many = (n: number) => Array.from({length: n}, (_, i) => ({id: `k${i}`, sidc: codes[i % codes.length]!, options: {amplifiers: {T: `U${i}`}}}));

    it('packs about square, inside a GPU texture, where a fixed 2048 width ran to 25,643 pixels', () => {
        const canvas = fakeCanvas();
        buildSymbolAtlas(many(3000), {pixelRatio: 2, canvas});
        expect(canvas.width).toBeLessThanOrEqual(16384);
        expect(canvas.height).toBeLessThanOrEqual(16384);
        expect(canvas.height / canvas.width).toBeLessThan(2);
    });

    it('throws past its largest side, and when the canvas gives no 2D context', () => {
        expect(() => buildSymbolAtlas(many(400), {pixelRatio: 2, maxSide: 512, canvas: fakeCanvas()})).toThrow(/past 512/);
        const dead = {width: 0, height: 0, getContext: () => null} as unknown as OffscreenCanvas;
        expect(() => buildSymbolAtlas(codes, {canvas: dead})).toThrow(/no 2D context/);
    });
});
