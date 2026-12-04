/**
 * Reads SVG markup without a DOM: which elements it uses (only those every output of this library
 * draws alike: the SVG, a canvas and the map's glyphs) and the box of what it draws, transforms
 * applied. Used for drawings a host registers, so they are checked once and sized like the parts.
 */
import {textWidth} from './amplifiers.js';

/** [x, y, width, height]. */
export type Box = readonly [number, number, number, number];

/** The elements a registered drawing may use: what the SVG, canvas and map glyph readers all draw. */
const DRAWN_ELEMENTS: readonly string[] = ['g', 'path', 'line', 'polyline', 'polygon', 'rect', 'circle', 'ellipse', 'text'];

/** An SVG transform as [a, b, c, d, e, f]. */
export type Matrix = readonly [number, number, number, number, number, number];
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

/** Attributes whose value is a length: a unit written after it (`12px`) is dropped, as every reader takes user units. */
const LENGTHS = new Set(['x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'stroke-width', 'font-size']);

/**
 * A host's drawing written as every reader of this library reads it alike: attributes double-quoted (the
 * map's and the canvas's readers take no single quotes), lengths without a `px` unit, and numeric character
 * references written as the characters they stand for. Run before the drawing is stored.
 */
export function normalizeMarkup(svg: string): string {
    const escaped = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    return svg
        .replace(TAG, (whole, close: string, name: string, attrs: string, self: string, special: string) => {
            if (special || close) return whole;
            const a = attributes(attrs);
            const written = Object.entries(a).map(([k, v]) => {
                const value = LENGTHS.has(k.toLowerCase()) ? v.replace(/^\s*(-?[\d.]+(?:e-?\d+)?)\s*px\s*$/i, '$1') : v;
                return ` ${k}="${value.replace(/"/g, "'")}"`;
            });
            return `<${name}${written.join('')}${self ? '/' : ''}>`;
        })
        .replace(/&#(x[0-9a-f]+|\d+);/gi, (whole, n: string) => {
            const code = n[0] === 'x' || n[0] === 'X' ? parseInt(n.slice(1), 16) : parseInt(n, 10);
            return Number.isFinite(code) && code > 0x1f && code <= 0x10ffff ? escaped(String.fromCodePoint(code)) : whole;
        });
}

const TAG = /<(\/?)([A-Za-z][\w:.-]*)\b([^>]*?)(\/?)>|<([!?])/g;
// A name starts where no name character precedes it, so a long run of them is read once, not from each character.
const ATTR = /(?<![\w:.-])([A-Za-z_:][\w:.-]*)\s*=\s*("([^"]*)"|'([^']*)')/g;

function attributes(s: string): Record<string, string> {
    const out: Record<string, string> = {};
    for (const m of s.matchAll(ATTR)) out[m[1]] = m[3] ?? m[4] ?? '';
    return out;
}

/**
 * What in `svg` the library's readers cannot draw alike, or should not take from a host: other elements
 * (`use`, `image`, `tspan`, gradients...), `style` and `class` (no stylesheet travels with a symbol), event
 * handlers and links, comments and declarations. Empty when the markup is fine.
 */
export function svgIssues(svg: string): string[] {
    const issues = new Set<string>();
    const open: string[] = [];
    for (const m of svg.matchAll(TAG)) {
        if (m[5]) {
            issues.add('comments, CDATA and declarations are not taken');
            continue;
        }
        const [, close, rawName, attrs, self] = m;
        const name = rawName.toLowerCase();
        if (!DRAWN_ELEMENTS.includes(name)) {
            issues.add(`<${rawName}> is not drawn alike on a canvas and a map (use ${DRAWN_ELEMENTS.join(', ')})`);
            continue;
        }
        if (close) {
            if (open.pop() !== name) issues.add(`</${rawName}> closes nothing open`);
            continue;
        }
        if (!self) open.push(name);
        for (const key of Object.keys(attributes(attrs))) {
            const k = key.toLowerCase();
            if (k.startsWith('on')) issues.add(`event handlers (${key}) are not taken`);
            else if (k === 'href' || k.endsWith(':href')) issues.add(`links (${key}) are not taken`);
            else if (k === 'style' || k === 'class') issues.add(`${key} is not taken: give paint as attributes (fill, stroke, stroke-width)`);
        }
    }
    if (open.length) issues.add(`<${open[open.length - 1]}> is not closed`);
    return [...issues];
}

const BLACK = new Set(['black', '#000', '#000000', 'rgb(0,0,0)', 'currentcolor']);
const WHITE = new Set(['white', '#fff', '#ffffff', 'rgb(255,255,255)']);

/**
 * The markup with black and white written as the parts write them (`#000000`, `#FFFFFF`), so the icon
 * color, monochrome and the unframed rule (Table XIV) recolor a registered drawing as they do a
 * standard one. `currentColor` counts as black: the icon color.
 */
export function normalizeColors(svg: string): string {
    return svg.replace(/\b(fill|stroke)\s*=\s*(["'])([^"']*)\2/g, (whole, attr: string, _q, value: string) => {
        const v = value.replace(/\s+/g, '').toLowerCase();
        if (BLACK.has(v)) return `${attr}="#000000"`;
        if (WHITE.has(v)) return `${attr}="#FFFFFF"`;
        return whole;
    });
}

function multiply(a: Matrix, b: Matrix): Matrix {
    return [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
}

/** A `transform` attribute as one matrix. */
export function parseTransform(t: string | undefined): Matrix {
    let m = IDENTITY;
    if (!t) return m;
    for (const [, name, args] of t.matchAll(/(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^()]*)\)/g)) {
        const a = args.trim().split(/[\s,]+/).filter(Boolean).map(Number);
        let n: Matrix = IDENTITY;
        if (name === 'matrix' && a.length === 6) n = [a[0], a[1], a[2], a[3], a[4], a[5]];
        else if (name === 'translate') n = [1, 0, 0, 1, a[0] ?? 0, a[1] ?? 0];
        else if (name === 'scale') n = [a[0] ?? 1, 0, 0, a[1] ?? a[0] ?? 1, 0, 0];
        else if (name === 'rotate') {
            const r = ((a[0] ?? 0) * Math.PI) / 180;
            const [cx, cy] = [a[1] ?? 0, a[2] ?? 0];
            const [c, s] = [Math.cos(r), Math.sin(r)];
            n = [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy];
        } else if (name === 'skewX') n = [1, 0, Math.tan(((a[0] ?? 0) * Math.PI) / 180), 1, 0, 0];
        else if (name === 'skewY') n = [1, Math.tan(((a[0] ?? 0) * Math.PI) / 180), 0, 1, 0, 0];
        m = multiply(m, n);
    }
    return m;
}

const num = (v: string | undefined, d = 0) => {
    const n = parseFloat(v ?? '');
    return Number.isFinite(n) ? n : d;
};

/** The points that bound a path: every end point, curve control points (their hull holds the curve) and arcs sampled. */
export function pathPoints(d: string): [number, number][] {
    const out: [number, number][] = [];
    const tokens = d.match(/[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?/g) ?? [];
    let i = 0;
    let cmd = '';
    let [x, y, sx, sy] = [0, 0, 0, 0];
    const next = () => Number(tokens[i++]);
    const isNum = () => i < tokens.length && !/^[A-Za-z]$/.test(tokens[i]);
    // Arc flags may be written run together ("a5 5 0 0110 10"): one digit each.
    const flag = () => {
        const t = tokens[i];
        if (t.length > 1 && (t[0] === '0' || t[0] === '1') && !t.startsWith('0.') && !t.startsWith('1.')) {
            tokens[i] = t.slice(1);
            return Number(t[0]);
        }
        i++;
        return Number(t);
    };
    while (i < tokens.length) {
        if (/^[A-Za-z]$/.test(tokens[i])) cmd = tokens[i++];
        else if (!cmd) break;
        const rel = cmd === cmd.toLowerCase();
        const C = cmd.toUpperCase();
        if (C === 'Z') {
            [x, y] = [sx, sy];
            continue;
        }
        if (!isNum()) continue;
        const px = (v: number) => (rel ? x + v : v);
        const py = (v: number) => (rel ? y + v : v);
        switch (C) {
            case 'M':
            case 'L':
            case 'T': {
                const nx = px(next());
                const ny = py(next());
                [x, y] = [nx, ny];
                if (C === 'M') {
                    [sx, sy] = [x, y];
                    cmd = rel ? 'l' : 'L';
                }
                out.push([x, y]);
                break;
            }
            case 'H':
                x = rel ? x + next() : next();
                out.push([x, y]);
                break;
            case 'V':
                y = rel ? y + next() : next();
                out.push([x, y]);
                break;
            case 'C': {
                const pts = [0, 1, 2].map(() => [px(next()), py(next())] as [number, number]);
                out.push(...pts);
                [x, y] = pts[2];
                break;
            }
            case 'S':
            case 'Q': {
                const pts = [0, 1].map(() => [px(next()), py(next())] as [number, number]);
                out.push(...pts);
                [x, y] = pts[1];
                break;
            }
            case 'A': {
                const rx = Math.abs(next());
                const ry = Math.abs(next());
                const rot = next();
                const large = flag();
                const sweep = flag();
                const ex = px(next());
                const ey = py(next());
                out.push(...arcPoints(x, y, rx, ry, rot, large, sweep, ex, ey));
                [x, y] = [ex, ey];
                break;
            }
            default:
                i++;
        }
    }
    return out;
}

/** An elliptical arc sampled (SVG's endpoint parameterisation, F.6.5). */
function arcPoints(x1: number, y1: number, rx: number, ry: number, rotDeg: number, large: number, sweep: number, x2: number, y2: number): [number, number][] {
    if (!rx || !ry) return [[x2, y2]];
    const phi = (rotDeg * Math.PI) / 180;
    const [c, s] = [Math.cos(phi), Math.sin(phi)];
    const dx = (x1 - x2) / 2;
    const dy = (y1 - y2) / 2;
    const x1p = c * dx + s * dy;
    const y1p = -s * dx + c * dy;
    const lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
    if (lambda > 1) {
        rx *= Math.sqrt(lambda);
        ry *= Math.sqrt(lambda);
    }
    const sign = large === sweep ? -1 : 1;
    const num2 = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
    const k = sign * Math.sqrt(Math.max(0, num2 / (rx * rx * y1p * y1p + ry * ry * x1p * x1p)));
    const cxp = (k * rx * y1p) / ry;
    const cyp = (-k * ry * x1p) / rx;
    const cx = c * cxp - s * cyp + (x1 + x2) / 2;
    const cy = s * cxp + c * cyp + (y1 + y2) / 2;
    const angle = (ux: number, uy: number, vx: number, vy: number) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
    const t1 = angle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
    let dt = angle((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
    if (!sweep && dt > 0) dt -= 2 * Math.PI;
    if (sweep && dt < 0) dt += 2 * Math.PI;
    const out: [number, number][] = [];
    for (let n = 1; n <= 24; n++) {
        const t = t1 + (dt * n) / 24;
        out.push([cx + rx * Math.cos(t) * c - ry * Math.sin(t) * s, cy + rx * Math.cos(t) * s + ry * Math.sin(t) * c]);
    }
    return out;
}

/** The points an element's outline passes through or is bounded by, in its own coordinates. */
function elementPoints(tag: string, a: Record<string, string>, text: string): [number, number][] {
    switch (tag) {
        case 'path':
            return pathPoints(a.d ?? '');
        case 'line':
            return [
                [num(a.x1), num(a.y1)],
                [num(a.x2), num(a.y2)],
            ];
        case 'polyline':
        case 'polygon': {
            const v = (a.points ?? '').trim().split(/[\s,]+/).filter(Boolean).map(Number);
            const out: [number, number][] = [];
            for (let i = 0; i + 1 < v.length; i += 2) out.push([v[i], v[i + 1]]);
            return out;
        }
        case 'rect': {
            const [x, y, w, h] = [num(a.x), num(a.y), num(a.width), num(a.height)];
            return w > 0 && h > 0 ? [[x, y], [x + w, y], [x + w, y + h], [x, y + h]] : [];
        }
        case 'circle':
        case 'ellipse': {
            const rx = tag === 'circle' ? num(a.r) : num(a.rx);
            const ry = tag === 'circle' ? num(a.r) : num(a.ry);
            const [cx, cy] = [num(a.cx), num(a.cy)];
            if (!(rx > 0 && ry > 0)) return [];
            const out: [number, number][] = [];
            for (let n = 0; n < 32; n++) out.push([cx + rx * Math.cos((n * Math.PI) / 16), cy + ry * Math.sin((n * Math.PI) / 16)]);
            return out;
        }
        case 'text': {
            const t = text.replace(/\s+/g, ' ').trim();
            if (!t) return [];
            const size = num(a['font-size'], 16);
            const w = textWidth(t, size);
            const anchor = a['text-anchor'];
            const x0 = num(a.x) - (anchor === 'middle' ? w / 2 : anchor === 'end' ? w : 0);
            const y = num(a.y);
            return [
                [x0, y - size * 0.75],
                [x0 + w, y + size * 0.25],
            ];
        }
        default:
            return [];
    }
}

/**
 * The box of everything `svg` draws, in its own coordinates (outlines, not stroke widths), or undefined
 * when it draws nothing. Transforms on groups and elements are applied; hidden elements are skipped.
 */
export function svgBounds(svg: string): Box | undefined {
    const stack: {m: Matrix; hidden: boolean}[] = [{m: IDENTITY, hidden: false}];
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    const tags = [...svg.matchAll(TAG)];
    for (let k = 0; k < tags.length; k++) {
        const [whole, close, rawName, attrs, self] = tags[k];
        if (!rawName) continue;
        const tag = rawName.toLowerCase();
        if (close) {
            if (tag === 'g' && stack.length > 1) stack.pop();
            continue;
        }
        const a = attributes(attrs);
        const top = stack[stack.length - 1];
        const m = multiply(top.m, parseTransform(a.transform));
        const hidden = top.hidden || a.display === 'none' || a.visibility === 'hidden';
        if (tag === 'g') {
            if (!self) stack.push({m, hidden});
            continue;
        }
        if (hidden) continue;
        let text = '';
        if (tag === 'text' && !self) {
            const start = (tags[k].index ?? 0) + whole.length;
            const end = svg.indexOf('</text>', start);
            text = end < 0 ? '' : svg.slice(start, end).replace(/<[^>]*>/g, '').replace(/</g, '');
        }
        for (const [px, py] of elementPoints(tag, a, text)) {
            const x = m[0] * px + m[2] * py + m[4];
            const y = m[1] * px + m[3] * py + m[5];
            if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
            x0 = Math.min(x0, x);
            y0 = Math.min(y0, y);
            x1 = Math.max(x1, x);
            y1 = Math.max(y1, y);
        }
    }
    return x0 <= x1 ? [x0, y0, x1 - x0, y1 - y0] : undefined;
}
