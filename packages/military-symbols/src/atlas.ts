/**
 * Many symbols at once, for maps that draw thousands of tracks from one image: an atlas packs every
 * distinct symbol once onto one canvas and says where each sits and where its anchor is, in the shape
 * deck.gl's IconLayer (`iconAtlas`, `iconMapping`) and MapLibre's `addImage` take. Built with a page
 * canvas or an OffscreenCanvas, so a worker can build it and transfer the bitmap.
 *
 * Symbols are drawn once per distinct code and options: a thousand tracks of a dozen kinds is a dozen
 * drawings.
 */
import {drawRendered, type SymbolCanvasContext} from './canvas.js';
import {renderSymbol, type RenderedSymbol, type SymbolOptions} from './render.js';

export interface AtlasSymbol {
    /** The key the host looks the symbol up by (by default the code). */
    readonly id?: string;
    readonly sidc: string;
    readonly options?: SymbolOptions;
}

export interface AtlasEntry {
    /** In device pixels on the atlas canvas. */
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
    /** The symbol's anchor, in device pixels from the entry's top left. */
    readonly anchorX: number;
    readonly anchorY: number;
    readonly problems: readonly string[];
}

export interface SymbolAtlas {
    readonly canvas: HTMLCanvasElement | OffscreenCanvas;
    /** Device pixels per CSS pixel: draw an entry at width / pixelRatio CSS pixels. */
    readonly pixelRatio: number;
    readonly entries: Readonly<Record<string, AtlasEntry>>;
    /** Codes this library could not draw (left out of the atlas), the invalid ones (`RenderedSymbol.invalid`) included. */
    readonly skipped: readonly string[];
}

export interface AtlasOptions {
    /** Device pixels per CSS pixel. Default 2, sharp on most screens. */
    readonly pixelRatio?: number;
    /** Gap between entries, in device pixels, so a sampled edge never takes a neighbor's. Default 2. */
    readonly padding?: number;
    /**
     * Widest the atlas grows before it starts a new row, in device pixels. Default: about square, so
     * neither side outgrows a GPU texture before it has to.
     */
    readonly maxWidth?: number;
    /**
     * The longest side allowed, in device pixels; past it `buildSymbolAtlas` throws rather than make a
     * canvas a GPU cannot take as one texture. Default 16384 (a common WebGL texture limit; deck.gl and
     * MapLibre upload the atlas as one).
     */
    readonly maxSide?: number;
    /** A canvas to draw on, resized to fit; by default a new one (a page canvas, or an OffscreenCanvas). */
    readonly canvas?: HTMLCanvasElement | OffscreenCanvas;
}

function newCanvas(w: number, h: number): HTMLCanvasElement | OffscreenCanvas {
    if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
    if (typeof document !== 'undefined') return Object.assign(document.createElement('canvas'), {width: w, height: h});
    throw new Error('buildSymbolAtlas: no canvas here; pass one as `canvas`');
}

/**
 * Packs the symbols onto one canvas, tallest first in rows (shelf packing). Each distinct id is drawn
 * once; an id given twice keeps its first symbol.
 */
export function buildSymbolAtlas(symbols: Iterable<AtlasSymbol | string>, options: AtlasOptions = {}): SymbolAtlas {
    const ratio = options.pixelRatio ?? 2;
    const pad = options.padding ?? 2;
    const maxSide = options.maxSide ?? 16384;
    const items: {id: string; r: RenderedSymbol; w: number; h: number}[] = [];
    const seen = new Set<string>();
    const skipped: string[] = [];
    for (const s of symbols) {
        const sym = typeof s === 'string' ? {sidc: s} : s;
        const id = sym.id ?? sym.sidc;
        if (seen.has(id)) continue;
        seen.add(id);
        const r = renderSymbol(sym.sidc, sym.options);
        if (!r.svg || !r.width || r.invalid) {
            skipped.push(id);
            continue;
        }
        items.push({id, r, w: Math.ceil(r.width * ratio), h: Math.ceil(r.height * ratio)});
    }
    // About square unless a width is given: a fixed 2048 grew 3,908 symbols to 25,643 pixels tall.
    const area = items.reduce((s, it) => s + (it.w + pad) * (it.h + pad), 0);
    const widest = items.reduce((m, it) => Math.max(m, it.w + 2 * pad), 0);
    const maxWidth = Math.max(64, widest, options.maxWidth ?? Math.min(maxSide, Math.ceil(Math.sqrt(area * 1.15))));
    // Shelves: tallest first, left to right, a new shelf when the row is full.
    const order = [...items].sort((a, b) => b.h - a.h);
    const placed = new Map<string, {x: number; y: number}>();
    let x = pad;
    let y = pad;
    let shelf = 0;
    let width = 0;
    for (const it of order) {
        if (x + it.w + pad > maxWidth && x > pad) {
            y += shelf + pad;
            x = pad;
            shelf = 0;
        }
        placed.set(it.id, {x, y});
        x += it.w + pad;
        shelf = Math.max(shelf, it.h);
        width = Math.max(width, x);
    }
    const height = y + shelf + pad;
    if (width > maxSide || height > maxSide) {
        throw new RangeError(`buildSymbolAtlas: ${items.length} symbols need ${width} x ${height} pixels, past ${maxSide} on a side: build several atlases, or use a lower pixelRatio`);
    }
    const canvas = options.canvas ?? newCanvas(Math.max(1, width), Math.max(1, height));
    canvas.width = Math.max(1, width);
    canvas.height = Math.max(1, height);
    const ctx = canvas.getContext('2d') as SymbolCanvasContext | null;
    if (!ctx) throw new Error('buildSymbolAtlas: the canvas gave no 2D context (out of memory, or a canvas already given another context)');
    const entries: Record<string, AtlasEntry> = {};
    for (const it of items) {
        const at = placed.get(it.id)!;
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        drawRendered(ctx, it.r, at.x / ratio + it.r.anchor.x, at.y / ratio + it.r.anchor.y);
        entries[it.id] = {x: at.x, y: at.y, width: it.w, height: it.h, anchorX: Math.round(it.r.anchor.x * ratio), anchorY: Math.round(it.r.anchor.y * ratio), problems: it.r.problems};
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    return {canvas, pixelRatio: ratio, entries, skipped};
}

/**
 * The atlas as deck.gl's IconLayer `iconMapping` (`mask: false`: the symbols keep their colors). Give
 * the layer `iconAtlas: atlas.canvas` and size icons with `getSize` in pixels times `pixelRatio`'s
 * inverse, or `sizeUnits: 'pixels'` and each entry's height / pixelRatio.
 */
export function deckIconMapping(atlas: SymbolAtlas): Record<string, {x: number; y: number; width: number; height: number; anchorX: number; anchorY: number; mask: false}> {
    const out: Record<string, {x: number; y: number; width: number; height: number; anchorX: number; anchorY: number; mask: false}> = {};
    for (const [id, e] of Object.entries(atlas.entries)) out[id] = {x: e.x, y: e.y, width: e.width, height: e.height, anchorX: e.anchorX, anchorY: e.anchorY, mask: false};
    return out;
}

/**
 * One atlas entry's pixels, for `map.addImage(id, image, {pixelRatio})` in MapLibre (whose icon is
 * centered: offset it by `iconOffset` from `atlasIconOffset`).
 */
export function atlasImage(atlas: SymbolAtlas, id: string): {width: number; height: number; data: Uint8ClampedArray} | undefined {
    const e = atlas.entries[id];
    const ctx = atlas.canvas.getContext('2d') as SymbolCanvasContext | null;
    if (!e || !ctx) return undefined;
    const img = ctx.getImageData(e.x, e.y, e.width, e.height);
    return {width: e.width, height: e.height, data: img.data};
}

/**
 * The `icon-offset` (in CSS pixels, before `icon-size`) that puts an entry's anchor on its point in
 * MapLibre, which centers an icon on its point.
 */
export function atlasIconOffset(atlas: SymbolAtlas, id: string): [number, number] | undefined {
    const e = atlas.entries[id];
    if (!e) return undefined;
    return [(e.width / 2 - e.anchorX) / atlas.pixelRatio, (e.height / 2 - e.anchorY) / atlas.pixelRatio];
}

/**
 * One symbol as an ImageBitmap, drawn on an OffscreenCanvas: in a worker, transfer it to the page
 * (`postMessage(bitmap, [bitmap])`). Needs OffscreenCanvas.
 */
export function symbolBitmap(sidc: string, options: SymbolOptions & {readonly pixelRatio?: number} = {}): {bitmap: ImageBitmap; width: number; height: number; anchor: {x: number; y: number}; problems: readonly string[]} | undefined {
    const r = renderSymbol(sidc, options);
    if (!r.svg || !r.width || r.invalid) return undefined;
    const ratio = options.pixelRatio ?? 1;
    const canvas = new OffscreenCanvas(Math.ceil(r.width * ratio), Math.ceil(r.height * ratio));
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.scale(ratio, ratio);
    drawRendered(ctx, r, r.anchor.x, r.anchor.y);
    return {bitmap: canvas.transferToImageBitmap(), width: r.width, height: r.height, anchor: r.anchor, problems: r.problems};
}
