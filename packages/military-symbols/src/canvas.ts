/**
 * The same symbol as `renderSymbol` draws, as an image a host can use where an SVG string does not fit:
 * drawn on a 2D canvas (a page's, an OffscreenCanvas in a worker, or a Node canvas that has Path2D), or
 * as a `data:` URL.
 *
 * The canvas is drawn from the SVG `renderSymbol` writes, element by element: groups with their
 * transform and the paint their children inherit, path, line, polyline, polygon, rect, circle, ellipse
 * and text. Nothing touches the DOM until a function is called, and only `symbolCanvas` without a
 * canvas given needs one (or OffscreenCanvas).
 */
import {svgDataUri} from './provider.js';
import {renderSymbol, type RenderedSymbol, type SymbolOptions} from './render.js';

/** The 2D context calls the symbol is drawn with: a page's canvas, an OffscreenCanvas, or a Node canvas with Path2D. */
export type SymbolCanvasContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface DrawSymbolOptions extends SymbolOptions {
    /** Where the symbol's anchor goes, in the context's units (CSS pixels unless it is scaled). Default 0, 0. */
    readonly x?: number;
    readonly y?: number;
}

/** Paint a child inherits from its group. */
interface Paint {
    fill: string;
    stroke: string;
    strokeWidth: number;
    dash: number[];
    cap: CanvasLineCap;
    join: CanvasLineJoin;
    miter: number;
    evenOdd: boolean;
    opacity: number;
    fillOpacity: number;
    strokeOpacity: number;
    fontFamily: string;
    fontSize: number;
    fontWeight: string;
    fontStyle: string;
    anchor: string;
    letterSpacing: number;
}

const DEFAULT_PAINT: Paint = {
    fill: '#000000',
    stroke: 'none',
    strokeWidth: 1,
    dash: [],
    cap: 'butt',
    join: 'miter',
    miter: 4,
    evenOdd: false,
    opacity: 1,
    fillOpacity: 1,
    strokeOpacity: 1,
    fontFamily: 'sans-serif',
    fontSize: 16,
    fontWeight: 'normal',
    fontStyle: 'normal',
    anchor: 'start',
    letterSpacing: 0,
};

// Attribute names carry digits (x1, y2).
const attrsOf = (s: string): Record<string, string> => Object.fromEntries([...s.matchAll(/([a-zA-Z][a-zA-Z0-9:-]*)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
// parseFloat: some parts write units (font-size="125px").
const num = (v: string | undefined, d = 0) => {
    const x = v === undefined ? NaN : parseFloat(v);
    return Number.isFinite(x) ? x : d;
};
const unescape = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

/** The paint an element's own attributes set over what it inherits. */
function paintOf(a: Record<string, string>, inherited: Paint): Paint {
    const p = {...inherited};
    if (a.fill !== undefined) p.fill = a.fill;
    if (a.stroke !== undefined) p.stroke = a.stroke;
    if (a['stroke-width'] !== undefined) p.strokeWidth = num(a['stroke-width'], 1);
    if (a['stroke-dasharray'] !== undefined) p.dash = a['stroke-dasharray'] === 'none' ? [] : a['stroke-dasharray'].split(/[\s,]+/).filter(Boolean).map(Number);
    if (a['stroke-linecap']) p.cap = a['stroke-linecap'] as CanvasLineCap;
    if (a['stroke-linejoin']) p.join = (a['stroke-linejoin'] === 'miter-clip' || a['stroke-linejoin'] === 'arcs' ? 'miter' : a['stroke-linejoin']) as CanvasLineJoin;
    if (a['stroke-miterlimit']) p.miter = num(a['stroke-miterlimit'], 4);
    if (a['fill-rule']) p.evenOdd = a['fill-rule'] === 'evenodd';
    if (a['fill-opacity'] !== undefined) p.fillOpacity = num(a['fill-opacity'], 1);
    if (a['stroke-opacity'] !== undefined) p.strokeOpacity = num(a['stroke-opacity'], 1);
    if (a['font-family']) p.fontFamily = a['font-family'];
    if (a['font-size']) p.fontSize = num(a['font-size'], 16);
    if (a['font-weight']) p.fontWeight = a['font-weight'];
    if (a['font-style']) p.fontStyle = a['font-style'];
    if (a['text-anchor']) p.anchor = a['text-anchor'];
    if (a['letter-spacing']) p.letterSpacing = num(a['letter-spacing']);
    return p;
}

/** An SVG transform attribute applied to the context. */
function applyTransform(ctx: SymbolCanvasContext, value: string | undefined): void {
    if (!value) return;
    for (const [, name, args] of value.matchAll(/([a-zA-Z]+)\s*\(([^)]*)\)/g)) {
        const a = args.split(/[\s,]+/).filter(Boolean).map(Number);
        if (name === 'translate') ctx.translate(a[0] ?? 0, a[1] ?? 0);
        else if (name === 'scale') ctx.scale(a[0] ?? 1, a[1] ?? a[0] ?? 1);
        else if (name === 'matrix' && a.length === 6) ctx.transform(a[0], a[1], a[2], a[3], a[4], a[5]);
        else if (name === 'rotate') {
            const [cx, cy] = [a[1] ?? 0, a[2] ?? 0];
            ctx.translate(cx, cy);
            ctx.rotate(((a[0] ?? 0) * Math.PI) / 180);
            ctx.translate(-cx, -cy);
        }
    }
}

/** A shape's outline, or undefined for an element that draws none. */
function shapeOf(tag: string, a: Record<string, string>): Path2D | undefined {
    const p = new Path2D();
    switch (tag) {
        case 'path':
            return a.d ? new Path2D(a.d) : undefined;
        case 'line':
            p.moveTo(num(a.x1), num(a.y1));
            p.lineTo(num(a.x2), num(a.y2));
            return p;
        case 'polyline':
        case 'polygon': {
            const pts = (a.points ?? '').trim().split(/[\s,]+/).map(Number);
            if (pts.length < 4) return undefined;
            p.moveTo(pts[0], pts[1]);
            for (let i = 2; i + 1 < pts.length; i += 2) p.lineTo(pts[i], pts[i + 1]);
            if (tag === 'polygon') p.closePath();
            return p;
        }
        case 'rect': {
            const [w, h] = [num(a.width), num(a.height)];
            if (!(w > 0 && h > 0)) return undefined;
            p.rect(num(a.x), num(a.y), w, h);
            return p;
        }
        case 'circle':
        case 'ellipse': {
            const rx = tag === 'circle' ? num(a.r) : num(a.rx);
            const ry = tag === 'circle' ? num(a.r) : num(a.ry);
            if (!(rx > 0 && ry > 0)) return undefined;
            p.ellipse(num(a.cx), num(a.cy), rx, ry, 0, 0, 2 * Math.PI);
            return p;
        }
        default:
            return undefined;
    }
}

const visible = (c: string) => c !== 'none' && c !== 'transparent';

function fillAndStroke(ctx: SymbolCanvasContext, shape: Path2D, paint: Paint, tag: string): void {
    // A line has no inside to fill.
    if (visible(paint.fill) && tag !== 'line') {
        ctx.globalAlpha = paint.opacity * paint.fillOpacity;
        ctx.fillStyle = paint.fill;
        ctx.fill(shape, paint.evenOdd ? 'evenodd' : 'nonzero');
    }
    if (visible(paint.stroke) && paint.strokeWidth > 0) {
        ctx.globalAlpha = paint.opacity * paint.strokeOpacity;
        ctx.strokeStyle = paint.stroke;
        ctx.lineWidth = paint.strokeWidth;
        ctx.lineCap = paint.cap;
        ctx.lineJoin = paint.join;
        ctx.miterLimit = paint.miter;
        ctx.setLineDash(paint.dash);
        ctx.stroke(shape);
    }
}

function drawText(ctx: SymbolCanvasContext, a: Record<string, string>, content: string, paint: Paint): void {
    // As SVG lays text out by default: runs of spaces, tabs and line breaks are one space, none at either
    // end; a no-break space is kept (`\s` and `trim()` would take it too).
    const text = unescape(content).replace(/[ \t\r\n]+/g, ' ').replace(/^ | $/g, '');
    if (!text) return;
    ctx.font = `${paint.fontStyle} ${paint.fontWeight} ${paint.fontSize}px ${paint.fontFamily}`;
    ctx.textAlign = paint.anchor === 'middle' ? 'center' : paint.anchor === 'end' ? 'end' : 'start';
    ctx.textBaseline = 'alphabetic';
    const spaced = ctx as {letterSpacing?: string};
    if (paint.letterSpacing && 'letterSpacing' in spaced) spaced.letterSpacing = `${paint.letterSpacing}px`;
    const [x, y] = [num(a.x), num(a.y)];
    // The halo copy is a stroke with no fill: drawn as SVG paints it, fill first, then stroke.
    if (visible(paint.fill)) {
        ctx.globalAlpha = paint.opacity * paint.fillOpacity;
        ctx.fillStyle = paint.fill;
        ctx.fillText(text, x, y);
    }
    if (visible(paint.stroke) && paint.strokeWidth > 0) {
        ctx.globalAlpha = paint.opacity * paint.strokeOpacity;
        ctx.strokeStyle = paint.stroke;
        ctx.lineWidth = paint.strokeWidth;
        ctx.lineJoin = paint.join;
        ctx.setLineDash([]);
        ctx.strokeText(text, x, y);
    }
    if (paint.letterSpacing && 'letterSpacing' in spaced) spaced.letterSpacing = '0px';
}

/** Draws the markup of an SVG `renderSymbol` wrote, in the SVG's own units. */
function drawMarkup(ctx: SymbolCanvasContext, markup: string): void {
    const stack: Paint[] = [DEFAULT_PAINT];
    // Elements skipped with everything they hold: an unreferenced mask, defs.
    let skip = 0;
    let text: {a: Record<string, string>; paint: Paint; content: string} | undefined;
    for (const m of markup.matchAll(/<(\/?)([a-zA-Z]+)\b([^>]*?)(\/?)>|([^<]+)/g)) {
        const [, close, tag, rawAttrs, self, chars] = m;
        if (chars !== undefined) {
            if (text && !skip) text.content += chars;
            continue;
        }
        if (skip) {
            if (!self) skip += close ? -1 : 1;
            continue;
        }
        if (close) {
            if (tag === 'g') {
                stack.pop();
                ctx.restore();
            } else if (tag === 'text' && text) {
                drawText(ctx, text.a, text.content, text.paint);
                ctx.restore();
                text = undefined;
            }
            continue;
        }
        const a = attrsOf(rawAttrs);
        if (tag === 'svg') continue;
        if (tag === 'mask' || tag === 'defs' || tag === 'clipPath' || tag === 'title' || a.display === 'none' || a.visibility === 'hidden') {
            if (!self) skip = 1;
            continue;
        }
        const inherited = stack[stack.length - 1];
        const paint = paintOf(a, inherited);
        if (a.opacity !== undefined) paint.opacity = inherited.opacity * num(a.opacity, 1);
        if (tag === 'g') {
            if (self) continue;
            ctx.save();
            applyTransform(ctx, a.transform);
            stack.push(paint);
            continue;
        }
        if (tag === 'text') {
            ctx.save();
            applyTransform(ctx, a.transform);
            if (self) ctx.restore();
            else text = {a, paint, content: ''};
            continue;
        }
        const shape = shapeOf(tag, a);
        if (!shape) continue;
        ctx.save();
        applyTransform(ctx, a.transform);
        fillAndStroke(ctx, shape, paint, tag);
        ctx.restore();
    }
}

/**
 * Draws a symbol on a 2D canvas with its anchor at `x`, `y` (the octagon's center, or the foot of a
 * headquarters staff), `size` as `renderSymbol` takes it, in the context's units. Returns the rendered
 * symbol, its `problems` included. Needs `Path2D` (every browser and worker; in Node, a canvas package
 * that provides it, such as skia-canvas or @napi-rs/canvas).
 */
export function drawSymbol(ctx: SymbolCanvasContext, sidc: string, options: DrawSymbolOptions = {}): RenderedSymbol {
    const r = renderSymbol(sidc, options);
    drawRendered(ctx, r, options.x ?? 0, options.y ?? 0);
    return r;
}

/** Draws a symbol `renderSymbol` already rendered, its anchor at `x`, `y`. */
export function drawRendered(ctx: SymbolCanvasContext, r: RenderedSymbol, x = 0, y = 0): void {
    if (!r.svg || !r.width || !r.height) return;
    const view = /viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/.exec(r.svg);
    if (!view) return;
    const [vx, vy, vw, vh] = view.slice(1).map(Number);
    ctx.save();
    ctx.translate(x - r.anchor.x, y - r.anchor.y);
    ctx.scale(r.width / vw, r.height / vh);
    ctx.translate(-vx, -vy);
    drawMarkup(ctx, r.svg.replace(/^<svg[^>]*>|<\/svg>\s*$/g, ''));
    ctx.restore();
}

export interface SymbolCanvasOptions extends SymbolOptions {
    /** Device pixels per CSS pixel; the canvas is this much larger and its CSS size the symbol's. Default the page's, or 1. */
    readonly pixelRatio?: number;
    /** A canvas to draw on, resized to fit; by default a new one (a page's canvas, or an OffscreenCanvas where there is no page). */
    readonly canvas?: HTMLCanvasElement | OffscreenCanvas;
}

export interface SymbolCanvas {
    readonly canvas: HTMLCanvasElement | OffscreenCanvas;
    /** The symbol's size and anchor in CSS pixels; the canvas is `pixelRatio` times larger. */
    readonly width: number;
    readonly height: number;
    readonly anchor: {readonly x: number; readonly y: number};
    readonly pixelRatio: number;
    readonly problems: readonly string[];
}

/** A canvas holding just the symbol, as `renderSymbol` crops it. */
export function symbolCanvas(sidc: string, options: SymbolCanvasOptions = {}): SymbolCanvas {
    const r = renderSymbol(sidc, options);
    const ratio = options.pixelRatio ?? (typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);
    const w = Math.max(1, Math.ceil(r.width * ratio));
    const h = Math.max(1, Math.ceil(r.height * ratio));
    let canvas = options.canvas;
    if (!canvas) {
        if (typeof document !== 'undefined') canvas = document.createElement('canvas');
        else if (typeof OffscreenCanvas !== 'undefined') canvas = new OffscreenCanvas(w, h);
        else throw new Error('symbolCanvas: no canvas here; pass one as `canvas`, or use drawSymbol with your own context');
    }
    canvas.width = w;
    canvas.height = h;
    if ('style' in canvas) {
        canvas.style.width = `${r.width}px`;
        canvas.style.height = `${r.height}px`;
    }
    const ctx = canvas.getContext('2d') as SymbolCanvasContext | null;
    if (ctx) {
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.clearRect(0, 0, r.width, r.height);
        drawRendered(ctx, r, r.anchor.x, r.anchor.y);
    }
    return {canvas, width: r.width, height: r.height, anchor: r.anchor, pixelRatio: ratio, problems: r.problems};
}

export interface SymbolDataUrl {
    /** A `data:image/svg+xml` URL; works anywhere, Node and workers included. */
    readonly url: string;
    readonly width: number;
    readonly height: number;
    readonly anchor: {readonly x: number; readonly y: number};
    readonly problems: readonly string[];
}

/** The symbol as a `data:image/svg+xml` URL, with its size and anchor in CSS pixels. */
export function symbolDataUrl(sidc: string, options: SymbolOptions = {}): SymbolDataUrl {
    const r = renderSymbol(sidc, options);
    return {url: r.svg ? svgDataUri(r.svg) : '', width: r.width, height: r.height, anchor: r.anchor, problems: r.problems};
}

/**
 * The symbol as a PNG `data:` URL, drawn on a canvas at `pixelRatio`. Needs a page's canvas (an
 * OffscreenCanvas has no synchronous `toDataURL`: use `symbolCanvas` and `convertToBlob` there).
 */
export function symbolPngDataUrl(sidc: string, options: SymbolCanvasOptions = {}): SymbolDataUrl {
    const c = symbolCanvas(sidc, options);
    if (!('toDataURL' in c.canvas)) throw new Error('symbolPngDataUrl: needs a page canvas; in a worker, use symbolCanvas(...).canvas.convertToBlob()');
    return {url: c.canvas.toDataURL('image/png'), width: c.width, height: c.height, anchor: c.anchor, problems: c.problems};
}
