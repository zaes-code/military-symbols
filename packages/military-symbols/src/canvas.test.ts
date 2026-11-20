import {drawSymbol, renderSymbol, symbolCanvas, symbolDataUrl, type SymbolCanvasContext} from '@zaes/military-symbols';
import {listEntities} from '@zaes/sidc/catalog';

/** Records the drawing calls a symbol makes; Node has no canvas. */
class RecordingPath {
    readonly ops: string[] = [];
    constructor(d?: string) {
        if (d) this.ops.push(`d ${d}`);
    }
    moveTo(x: number, y: number) {
        this.ops.push(`M${x},${y}`);
    }
    lineTo(x: number, y: number) {
        this.ops.push(`L${x},${y}`);
    }
    closePath() {
        this.ops.push('Z');
    }
    rect(...a: number[]) {
        this.ops.push(`rect ${a}`);
    }
    ellipse(...a: number[]) {
        this.ops.push(`ellipse ${a.slice(0, 4)}`);
    }
}

function recorder() {
    const calls: string[] = [];
    const state: Record<string, unknown> = {};
    const ctx = new Proxy(state, {
        get(target, key: string) {
            if (key in target) return target[key];
            return (...args: unknown[]) => calls.push(`${key}(${args.map((a) => (a instanceof RecordingPath ? `[${a.ops.length} ops]` : JSON.stringify(a))).join(',')})`);
        },
        set(target, key: string, value) {
            target[key] = value;
            calls.push(`${key}=${JSON.stringify(value)}`);
            return true;
        },
    });
    return {ctx: ctx as unknown as SymbolCanvasContext, calls};
}

beforeAll(() => {
    (globalThis as {Path2D?: unknown}).Path2D = RecordingPath;
});
afterAll(() => {
    delete (globalThis as {Path2D?: unknown}).Path2D;
});

describe('canvas output', () => {
    it('draws a friend armor unit: the frame filled and stroked, the icon, its text, anchored where asked', () => {
        const {ctx, calls} = recorder();
        const r = drawSymbol(ctx, '150310001612110000000000000000', {size: 60, x: 100, y: 50, amplifiers: {T: 'A1'}});
        expect(r.problems).toEqual([]);
        // The anchor goes to (100, 50): translate by it less the symbol's own anchor.
        expect(calls[1]).toBe(`translate(${JSON.stringify(100 - r.anchor.x)},${JSON.stringify(50 - r.anchor.y)})`);
        expect(calls).toContain('fillStyle="rgb(128,224,255)"');
        expect(calls.filter((c) => c.startsWith('fill(')).length).toBeGreaterThan(0);
        expect(calls.filter((c) => c.startsWith('stroke(')).length).toBeGreaterThan(1);
        expect(calls).toContain('fillText("A1",103.6,457.58)');
        // Every save is restored.
        expect(calls.filter((c) => c.startsWith('save(')).length).toBe(calls.filter((c) => c.startsWith('restore(')).length);
    });

    it('draws every 2525E icon and point without a stray state or an unread element', () => {
        for (const set of ['01', '05', '10', '15', '20', '25', '27', '30', '35', '36', '40', '50', '60']) {
            for (const e of listEntities({symbolSet: set})) {
                if (e.kind !== 'icon' && e.kind !== 'point') continue;
                const {ctx, calls} = recorder();
                const sidc = `1503${set}0000${e.code}00000000000000`;
                drawSymbol(ctx, sidc);
                expect(calls.filter((c) => c.startsWith('save(')).length, sidc).toBe(calls.filter((c) => c.startsWith('restore(')).length);
                expect(calls.some((c) => c.startsWith('fill(') || c.startsWith('stroke(') || c.startsWith('fillText(')), sidc).toBe(true);
            }
        }
    });

    it('sizes a canvas to the symbol at the pixel ratio', () => {
        const made: {width: number; height: number}[] = [];
        const {ctx} = recorder();
        const canvas = {width: 0, height: 0, getContext: () => ctx} as unknown as OffscreenCanvas;
        const c = symbolCanvas('150310001612110000000000000000', {size: 60, pixelRatio: 2, canvas});
        made.push({width: canvas.width, height: canvas.height});
        expect(made[0]).toEqual({width: Math.ceil(c.width * 2), height: Math.ceil(c.height * 2)});
        expect(c.anchor).toEqual(renderSymbol('150310001612110000000000000000', {size: 60}).anchor);
    });

    it('gives the SVG as a data URL with its size and anchor', () => {
        const d = symbolDataUrl('150310001612110000000000000000', {size: 60});
        const r = renderSymbol('150310001612110000000000000000', {size: 60});
        expect(d.url.startsWith('data:image/svg+xml')).toBe(true);
        expect(decodeURIComponent(d.url.slice(d.url.indexOf(',') + 1))).toBe(r.svg);
        expect([d.width, d.height, d.anchor]).toEqual([r.width, r.height, r.anchor]);
    });
});
