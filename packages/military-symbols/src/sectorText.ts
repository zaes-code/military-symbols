// One layout for the words of sectors 1 and 2. The standard's plates letter each modifier at its own
// size and height (an "A" at 85, a "CSAR" at 48, a baseline anywhere from 341 to 346), so two symbols
// side by side seldom carry their sector text alike. The template draws every word modifier the same
// way: one size, one baseline per sector, centered on the octagon, shrunk (never grown) where a long
// word would leave the sector. The plates' own lettering stays available as `sectorText: 'plate'`.
import {textWidth} from './amplifiers.js';
import type {Part} from './parts/types.js';
import {frameInsideAt} from './taskForce.js';

/** The template, in part units: the octagon's center line, the size and each sector's baseline. */
export const SECTOR_TEXT = {
    x: 305,
    size: 60,
    baseline: {1: 343.5, 2: 493.5},
    /** The widest a word may run: the octagon's width where sector 2's baseline meets it, less a margin. */
    maxWidth: 136,
} as const;

/** Cap height as a share of the font size, for the box of upper-case lettering. */
const CAP = 0.716;

/**
 * Symbol sets the template leaves alone: sea subsurface and missiles stack their modifiers in
 * vertical sectors at the octagon's sides, and control measure points have no sectors.
 */
export const SECTOR_TEXT_EXEMPT: ReadonlySet<string> = new Set(['02', '06', '25']);

const templated = new WeakMap<Part, Part>();

/** The size a word is drawn at: the template's, or less where it would run wider than a sector. */
function fit(word: string): number {
    const w = textWidth(word, SECTOR_TEXT.size);
    return w > SECTOR_TEXT.maxWidth ? Math.floor((SECTOR_TEXT.size * SECTOR_TEXT.maxWidth * 10) / w) / 10 : SECTOR_TEXT.size;
}

/** A `<text>` element's attributes without its place, size, anchor or transform. */
function keptAttributes(attributes: string): string {
    return attributes.replace(/\s(x|y|font-size|text-anchor|transform)="[^"]*"/g, '');
}

/**
 * A sector modifier drawn with the template: only a modifier whose drawing is one word (in any
 * number of plain groups) changes; one with lines or shapes, or several words, keeps its drawing.
 */
export function templateModifier(p: Part, sector: 1 | 2): Part {
    const done = templated.get(p);
    if (done) return done;
    let out = p;
    const svg = p[4];
    const texts = svg.match(/<text\b/g)?.length ?? 0;
    const shapes = /<(path|line|polygon|polyline|circle|ellipse|rect|image|use)\b/.test(svg);
    const m = /<text\b([^>]*)>([^<]*)<\/text>/.exec(svg);
    // A word the standard sets beside the middle, so the main icon (a medical unit's cross) does not
    // cover it, keeps its plate's lettering: the room beside the icon is its own.
    const offset = m && !/transform=/.test(svg) && Math.abs(Number(/\sx="([^"]*)"/.exec(m[1])?.[1] ?? SECTOR_TEXT.x) - SECTOR_TEXT.x) > 10;
    if (texts === 1 && !shapes && m && !offset) {
        const word = m[2];
        const size = fit(word.trim());
        const baseline = SECTOR_TEXT.baseline[sector];
        const w = textWidth(word.trim(), size);
        const text = `<text${keptAttributes(m[1])} font-size="${size}" text-anchor="middle" x="${SECTOR_TEXT.x}" y="${baseline}">${word}</text>`;
        out = [round(SECTOR_TEXT.x - w / 2), round(baseline - CAP * size), round(w), round(CAP * size), text];
    }
    templated.set(p, out);
    return out;
}

/** Room kept between a sector's drawing and the inside of the frame, in part units. */
export const FRAME_CLEARANCE = 6;

/** The sectors' inner limits (2525E Figure 5): sector 1 ends, and sector 2 starts, at these heights. */
const SECTOR_LIMIT = {1: 344.5, 2: 444.5} as const;

const cleared = new WeakMap<Part, Map<string, Part>>();

/**
 * A sector drawing kept `FRAME_CLEARANCE` inside the frame, measured where the frame crosses the drawing's
 * middle: moved in (down for sector 1, up for sector 2), and made smaller about its inner edge only
 * where its sector has no more room. A drawing already clear is returned as it is.
 */
export function clearOfFrame(p: Part, sector: 1 | 2, frameSvg: string): Part {
    let byFrame = cleared.get(p);
    const done = byFrame?.get(frameSvg);
    if (done) return done;
    let out = p;
    const [x, y, w, h] = p;
    const inside = frameInsideAt(frameSvg, x + w / 2);
    if (inside && h > 0) {
        const limit = SECTOR_LIMIT[sector];
        if (sector === 1) {
            const want = inside.top + FRAME_CLEARANCE;
            if (y < want) {
                const k = Math.min(1, (limit - want) / h);
                out = moved(p, k, want, x + w / 2, y, h);
            }
        } else {
            const want = inside.bottom - FRAME_CLEARANCE;
            if (y + h > want) {
                const k = Math.min(1, (want - limit) / h);
                out = moved(p, k, want - h * k, x + w / 2, y, h);
            }
        }
    }
    if (!byFrame) cleared.set(p, (byFrame = new Map()));
    if (byFrame.size >= 16) byFrame.delete(byFrame.keys().next().value!);
    byFrame.set(frameSvg, out);
    return out;
}

/** A part scaled by `k` about its middle line and moved so its top is at `top`. */
function moved(p: Part, k: number, top: number, cx: number, y: number, h: number): Part {
    if (k <= 0) return p;
    const dy = top - y * k;
    const t = k === 1 ? `translate(0 ${round(top - y)})` : `translate(${round(cx * (1 - k))} ${round(dy)}) scale(${Math.round(k * 1000) / 1000})`;
    return [round(cx - (cx - p[0]) * k), round(top), round(p[2] * k), round(h * k), `<g transform="${t}">${p[4]}</g>`];
}

const round = (n: number) => Math.round(n * 100) / 100;
