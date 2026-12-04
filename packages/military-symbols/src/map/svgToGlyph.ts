/**
 * A rendered symbol as an engine glyph: its SVG's shapes as paths and its text as text parts, so the
 * engine's renderers, editor and exporters draw it with the same marks as every other symbol.
 *
 * Reads the SVG `renderSymbol` writes, no other: line, polyline, polygon, path, rect, circle, ellipse
 * and text, inside groups that may carry a transform (translate, scale, rotate, matrix) and paint
 * (fill, stroke, stroke-width, stroke-dasharray) their children inherit. Shapes keep their colors as
 * CSS. Curves, arcs and transformed circles are flattened. A text's halo copy (drawn with no fill) is
 * dropped: the engine gives a text its own halo, and only text marked `data-halo` (outside the frame) has one.
 */
import {parsePath, type GlyphDef, type GlyphPart} from '@zaes/symbology-engine';
import {textWidth} from '../amplifiers.js';
import type {RenderedSymbol} from '../render.js';
// One transform reader for the SVG's box, the canvas and the map: three that disagreed (skew) drew a host's
// drawing three ways.
import {parseTransform, type Matrix} from '../svgBounds.js';

const multiply = (m: Matrix, n: Matrix): Matrix => [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
];

const apply = (m: Matrix, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

interface Paint {
    fill?: string;
    stroke?: string;
    width?: number;
    dash?: string;
    evenOdd?: boolean;
    /** fill-opacity and stroke-opacity, each times every `opacity` above it. */
    fillAlpha?: number;
    strokeAlpha?: number;
    /** The product of `opacity` on this element and its groups. */
    alpha?: number;
    /** stroke-linecap and stroke-linejoin, inherited; SVG's defaults are butt and miter. */
    cap?: string;
    join?: string;
    /** font-weight, inherited. */
    weight?: string;
}

const NAMED: Record<string, [number, number, number]> = {black: [0, 0, 0], white: [255, 255, 255]};

/**
 * A color with an opacity folded in, as rgba: glyph parts carry no opacity of their own. A color this
 * cannot read is kept as it is (opaque).
 */
function withAlpha(color: string, alpha: number): string {
    if (alpha >= 1 || color === 'none') return color;
    const c = color.trim().toLowerCase();
    let rgb: number[] | undefined = NAMED[c];
    let a = 1;
    const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(c);
    if (hex) {
        const h = hex[1].length === 3 ? [...hex[1]].map((x) => x + x).join('') : hex[1];
        rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    }
    const fn = /^rgba?\(([^)]*)\)$/.exec(c);
    if (fn) {
        const v = fn[1].split(/[\s,/]+/).filter(Boolean).map(Number);
        if (v.length >= 3 && v.every(Number.isFinite)) [rgb, a] = [v.slice(0, 3), v[3] ?? 1];
    }
    if (!rgb) return color;
    return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${+(a * Math.max(0, alpha)).toFixed(3)})`;
}

const opacityOf = (v: string | undefined): number | undefined => {
    if (v === undefined) return undefined;
    const n = parseFloat(v);
    return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : undefined;
};

// Attribute names carry digits (x1, y2): a letters-only pattern collapsed every <line> to the origin.
const attrs = (s: string): Record<string, string> => Object.fromEntries([...s.matchAll(/(?<![a-zA-Z0-9:-])([a-zA-Z][a-zA-Z0-9:-]*)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
// parseFloat: a value may carry a unit (font-size="66px").
const n = (v: string | undefined, d = 0) => {
    const x = v === undefined ? NaN : parseFloat(v);
    return Number.isFinite(x) ? x : d;
};

/** A shape's outline as SVG path data in its own coordinates, or undefined for an element that draws none. */
function pathOf(tag: string, a: Record<string, string>): string | undefined {
    switch (tag) {
        case 'path':
            return a.d;
        case 'line':
            return `M${n(a.x1)} ${n(a.y1)}L${n(a.x2)} ${n(a.y2)}`;
        case 'polyline':
        case 'polygon': {
            const pts = (a.points ?? '').trim().split(/[\s,]+/).map(Number);
            if (pts.length < 4) return undefined;
            let d = `M${pts[0]} ${pts[1]}`;
            for (let i = 2; i + 1 < pts.length; i += 2) d += `L${pts[i]} ${pts[i + 1]}`;
            return tag === 'polygon' ? `${d}Z` : d;
        }
        case 'rect': {
            const [x, y, w, h] = [n(a.x), n(a.y), n(a.width), n(a.height)];
            return w > 0 && h > 0 ? `M${x} ${y}H${x + w}V${y + h}H${x}Z` : undefined;
        }
        case 'circle':
        case 'ellipse': {
            const [cx, cy] = [n(a.cx), n(a.cy)];
            const rx = tag === 'circle' ? n(a.r) : n(a.rx);
            const ry = tag === 'circle' ? n(a.r) : n(a.ry);
            return rx > 0 && ry > 0 ? `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z` : undefined;
        }
        default:
            return undefined;
    }
}

/**
 * The glyph of a rendered symbol: parts in the SVG's own units, the anchor where the symbol's
 * anchor is, and a scale making one unit `pxPerUnit` CSS pixels (with the engine's GLYPH_PX).
 */
export function svgToGlyph(rendered: RenderedSymbol, glyphPx: number): GlyphDef {
    const view = /viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/.exec(rendered.svg);
    if (!view) return {parts: []};
    const [vx, vy, vw, vh] = view.slice(1).map(Number);
    // Units per pixel of the rendered symbol, to put its anchor (in pixels) into units.
    const unitsPerPx = vw / rendered.width;
    const origin: Matrix = [1, 0, 0, 1, -vx, -vy];
    const parts: GlyphPart[] = [];
    const stack: {matrix: Matrix; paint: Paint; skip: boolean}[] = [{matrix: origin, paint: {}, skip: false}];
    let text: {a: Record<string, string>; matrix: Matrix; paint: Paint} | undefined;

    const paintOf = (a: Record<string, string>, inherited: Paint): Paint => ({
        fill: a.fill ?? inherited.fill,
        stroke: a.stroke ?? inherited.stroke,
        width: a['stroke-width'] !== undefined ? parseFloat(a['stroke-width']) : inherited.width,
        dash: a['stroke-dasharray'] ?? inherited.dash,
        // fill-rule is inherited, and a child may set it back to nonzero.
        evenOdd: a['fill-rule'] !== undefined ? a['fill-rule'] === 'evenodd' : inherited.evenOdd,
        // fill-opacity and stroke-opacity are inherited; opacity multiplies down the groups.
        fillAlpha: opacityOf(a['fill-opacity']) ?? inherited.fillAlpha,
        strokeAlpha: opacityOf(a['stroke-opacity']) ?? inherited.strokeAlpha,
        alpha: (inherited.alpha ?? 1) * (opacityOf(a.opacity) ?? 1),
        cap: a['stroke-linecap'] ?? inherited.cap,
        join: a['stroke-linejoin'] ?? inherited.join,
        weight: a['font-weight'] ?? inherited.weight,
    });

    for (const m of rendered.svg.matchAll(/<(\/?)([a-zA-Z]+)((?:\s[^<>]*?)?)(\/?)>|([^<]+)/g)) {
        const [, close, tag, rawAttrs, selfClose, content] = m;
        const top = stack[stack.length - 1];
        if (content !== undefined) {
            if (text && content.trim()) emitText(content, text, parts);
            continue;
        }
        if (tag === 'svg') continue;
        if (close) {
            if (tag === 'g' || tag === 'mask' || tag === 'defs') stack.pop();
            if (tag === 'text') text = undefined;
            continue;
        }
        const a = attrs(rawAttrs ?? '');
        const matrix = multiply(top.matrix, parseTransform(a.transform));
        const paint = paintOf(a, top.paint);
        if (tag === 'g' || tag === 'mask' || tag === 'defs') {
            if (!selfClose) stack.push({matrix, paint, skip: top.skip || tag !== 'g'});
            continue;
        }
        if (top.skip) continue;
        if (tag === 'text') {
            text = {a, matrix, paint};
            continue;
        }
        const d = pathOf(tag, a);
        if (!d) continue;
        const fillAlpha = (paint.fillAlpha ?? 1) * (paint.alpha ?? 1);
        const strokeAlpha = (paint.strokeAlpha ?? 1) * (paint.alpha ?? 1);
        const fill = withAlpha(paint.fill === undefined ? '#000000' : paint.fill, fillAlpha);
        const stroke = paint.stroke === undefined ? undefined : withAlpha(paint.stroke, strokeAlpha);
        const visibleFill = fill !== 'none' && fillAlpha > 0;
        const visibleStroke = stroke !== undefined && stroke !== 'none' && (paint.width ?? 1) > 0 && strokeAlpha > 0;
        if (!visibleFill && !visibleStroke) continue;
        // The transform applied to the flattened points; the stroke widened by its scale.
        const contours: {d: string; points: [number, number][]}[] = [];
        for (const sub of parsePath(d)) {
            let one = '';
            sub.points.forEach(([x, y], i) => {
                const [px, py] = apply(matrix, x, y);
                one += `${i ? 'L' : 'M'}${round(px)} ${round(py)}`;
            });
            if (sub.closed) one += 'Z';
            if (one) contours.push({d: one, points: sub.points});
        }
        if (!contours.length) continue;
        const k = Math.sqrt(Math.abs(matrix[0] * matrix[3] - matrix[1] * matrix[2]));
        const dash = paint.dash && paint.dash !== 'none' ? paint.dash.split(/[\s,]+/).map((v) => Number(v) * k).filter((v) => v > 0) : undefined;
        // The stroke's ends and corners as SVG draws them (butt and miter unless the element says): the
        // engine draws round ones unless told, which rounded the open ends of the air, space and subsurface
        // frames and every frame's corners.
        const strokeOf = {stroke: visibleStroke ? stroke! : 'none', width: (paint.width ?? 1) * k, ...(dash?.length ? {dash} : {}), cap: capOf(paint.cap), join: joinOf(paint.join)};
        const all = contours.map((c) => c.d).join('');
        // The engine strokes a filled shape's outline as a closed ring, solid (its dash pattern goes only to
        // lines). So an outline round a fill is a part of its own when it is dashed (a planned frame drawn as
        // one filled polygon) or open: SVG strokes an open path only where it runs, and the air, space and
        // subsurface frames are open at one side, which the map drew closed by a line. (Several contours
        // filled by nonzero already draw their stroke apart, below.)
        const open = contours.some(({d: path, points: pts}) => {
            const [a, b] = [pts[0], pts[pts.length - 1]];
            return !path.endsWith('Z') && pts.length > 2 && Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-6;
        });
        if ((dash?.length || open) && visibleFill && visibleStroke && (paint.evenOdd || contours.length === 1)) {
            parts.push({d: all, fill, stroke: 'none', width: 0, ...(paint.evenOdd ? {evenOdd: true} : {})});
            parts.push({d: all, fill: 'none', ...strokeOf});
            continue;
        }
        if (paint.evenOdd || contours.length === 1 || !visibleFill) {
            parts.push({d: all, fill: visibleFill ? fill : 'none', ...strokeOf, ...(paint.evenOdd ? {evenOdd: true} : {})});
            continue;
        }
        // SVG fills by the nonzero rule; the glyphs by even-odd, or every contour solid. Neither is nonzero
        // when contours are wound against each other: Enclosed Facility's dome outline (20 121001) is a
        // contour and a hole wound against it, Datum (25 211500) a circle with quarters wound with it (solid)
        // and against it (holes). So the fill is split where nonzero puts it: each outline with its holes,
        // drawn even-odd, and the stroke, if any, drawn on its own over every contour.
        for (const group of nonzeroGroupsOf(d, contours)) {
            parts.push({d: group.map((i) => contours[i].d).join(''), fill, stroke: 'none', width: 0, ...(group.length > 1 ? {evenOdd: true} : {})});
        }
        if (visibleStroke) parts.push({d: all, fill: 'none', ...strokeOf});
    }

    const scale = 1 / unitsPerPx / glyphPx;
    return {parts, box: Math.max(vw, vh), scale, anchor: [rendered.anchor.x * unitsPerPx, rendered.anchor.y * unitsPerPx]};
}

/** The winding number of a point about contours (closed or not: a fill closes them). */
function winding(contours: [number, number][][], x: number, y: number): number {
    let w = 0;
    for (const c of contours) {
        for (let i = 0; i < c.length; i++) {
            const [x0, y0] = c[i];
            const [x1, y1] = c[(i + 1) % c.length];
            if (y0 <= y ? y1 > y && (x1 - x0) * (y - y0) - (x - x0) * (y1 - y0) > 0 : y1 <= y && (x1 - x0) * (y - y0) - (x - x0) * (y1 - y0) < 0) w += y0 <= y ? 1 : -1;
        }
    }
    return w;
}

/** A contour's centroid, given its signed area (its first point when it has none). */
function centroid(c: [number, number][], area: number): [number, number] {
    if (!area) return c[0];
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < c.length; i++) {
        const [x0, y0] = c[i];
        const [x1, y1] = c[(i + 1) % c.length];
        const f = x0 * y1 - x1 * y0;
        cx += (x0 + x1) * f;
        cy += (y0 + y1) * f;
    }
    return [cx / (6 * area), cy / (6 * area)];
}

/** Whether a point lies within `tolerance` of a contour's edge. */
function nearEdge(c: [number, number][], x: number, y: number, tolerance: number): boolean {
    for (let i = 0; i < c.length; i++) {
        const [x0, y0] = c[i];
        const [x1, y1] = c[(i + 1) % c.length];
        const dx = x1 - x0;
        const dy = y1 - y0;
        const t = dx || dy ? Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy))) : 0;
        if (Math.hypot(x - x0 - t * dx, y - y0 - t * dy) <= tolerance) return true;
    }
    return false;
}

/**
 * `nonzeroGroups` by the path's own data (the groups depend on nothing else): an icon drawn again with other
 * amplifier text, or in another identity, is not nested again. At most this many paths are kept.
 */
const groupCache = new Map<string, number[][]>();
const MAX_GROUP_CACHE = 2000;
function nonzeroGroupsOf(d: string, contours: readonly {points: [number, number][]}[]): number[][] {
    let groups = groupCache.get(d);
    if (!groups) {
        groups = nonzeroGroups(contours.map((c) => c.points));
        if (groupCache.size >= MAX_GROUP_CACHE) groupCache.delete(groupCache.keys().next().value as string);
        groupCache.set(d, groups);
    }
    return groups;
}

/**
 * Contours filled by the nonzero rule, as groups that fill the same drawn even-odd: each an outline (where
 * the winding number leaves 0) with the holes inside it (where it returns to 0). A contour that changes the
 * winding from one nonzero value to another bounds nothing and is left out.
 */
function nonzeroGroups(contours: [number, number][][]): number[][] {
    const area = contours.map((c) => c.reduce((s, [x, y], i) => {
        const [nx, ny] = c[(i + 1) % c.length];
        return s + x * ny - nx * y;
    }, 0) / 2);
    const dir = area.map((v) => (v > 0 ? 1 : v < 0 ? -1 : 0));
    // Each contour's box: a point outside a contour's box (by more than the edge tolerance) is outside it and
    // not near its edge, so most pairs are settled without walking either contour. The answers are the same;
    // the work was every point of every pair (128 ms for one agricultural icon).
    const boxes = contours.map((c) => {
        let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
        for (const [x, y] of c) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
        }
        return [x0, y0, x1, y1] as const;
    });
    const TOL = 0.05;
    const outsideBox = (j: number, x: number, y: number, pad = 0) => x < boxes[j][0] - pad || x > boxes[j][2] + pad || y < boxes[j][1] - pad || y > boxes[j][3] + pad;
    const windingOf = (j: number, x: number, y: number) => (outsideBox(j, x, y) ? 0 : winding([contours[j]], x, y));
    const near = (j: number, x: number, y: number) => !outsideBox(j, x, y, TOL) && nearEdge(contours[j], x, y, TOL);
    const disjoint = (i: number, j: number) => boxes[i][2] < boxes[j][0] - TOL || boxes[i][0] > boxes[j][2] + TOL || boxes[i][3] < boxes[j][1] - TOL || boxes[i][1] > boxes[j][3] + TOL;
    // Each contour's parent: the smallest contour around most of its outline. Not its first point alone: an
    // X drawn in an oval's opening starts where its arm overlaps the oval's ring, and was taken as nested in
    // the oval, its winding adding to the oval's, and left out. A contour wound as an outline is and reaching
    // outside it (a fill bridging a hairline gap between two contours) only overlaps it: it has no parent
    // there and is an outline of its own.
    const within = (j: number, c: [number, number][]) => c.every(([x, y]) => windingOf(j, x, y) !== 0 || near(j, x, y));
    // Each edge votes at its middle, by its length. Edges along the candidate's own (a hole whose corners
    // touch its outline, or touch another hole) decide nothing; with as much clearly in as out, the
    // contour's centroid does.
    const around = (j: number, c: [number, number][], i: number) => {
        let vote = 0;
        for (let k = 0; k < c.length; k++) {
            const [x0, y0] = c[k];
            const [x1, y1] = c[(k + 1) % c.length];
            const [x, y] = [(x0 + x1) / 2, (y0 + y1) / 2];
            if (!near(j, x, y)) vote += (windingOf(j, x, y) !== 0 ? 1 : -1) * Math.hypot(x1 - x0, y1 - y0);
        }
        if (vote) return vote > 0;
        const [x, y] = centroid(c, area[i]);
        return windingOf(j, x, y) !== 0;
    };
    const outline = contours.map((c, j) => {
        let w = 0;
        for (let k = 0; k < contours.length; k++) if (k !== j) w += windingOf(k, c[0][0], c[0][1]);
        return w === 0;
    });
    const parent = contours.map((c, i) => {
        let best = -1;
        for (let j = 0; j < contours.length; j++) {
            if (j === i || Math.abs(area[j]) <= Math.abs(area[i]) || disjoint(i, j)) continue;
            if (!around(j, c, i) || (dir[i] === dir[j] && outline[j] && !within(j, c))) continue;
            if (best < 0 || Math.abs(area[j]) < Math.abs(area[best])) best = j;
        }
        return best;
    });
    const groups: number[][] = [];
    const visit = (i: number, outside: number, group: number[] | undefined): void => {
        const inside = outside + dir[i];
        if (outside === 0 && inside !== 0) {
            group = [i];
            groups.push(group);
        } else if (outside !== 0 && inside === 0) group?.push(i);
        contours.forEach((_c, j) => {
            if (parent[j] === i) visit(j, inside, inside === 0 ? undefined : group);
        });
    };
    contours.forEach((_c, i) => {
        if (parent[i] < 0) visit(i, 0, undefined);
    });
    return groups;
}

/** A text element as a glyph's centered text: its anchor turned into a center, its baseline into a middle. */
function emitText(content: string, t: {a: Record<string, string>; matrix: Matrix; paint: Paint}, parts: GlyphPart[]): void {
    // The renderer's halo copy (a stroked text under the text): the engine draws its own halo.
    if (t.a['data-text-halo'] === 'true') return;
    const given = t.a.fill ?? t.paint.fill ?? '#000000';
    const alpha = (t.paint.fillAlpha ?? 1) * (t.paint.alpha ?? 1);
    const k = Math.sqrt(Math.abs(t.matrix[0] * t.matrix[3] - t.matrix[1] * t.matrix[2]));
    // A stroke on text is an outline over the letters (a white CTA outlined in black).
    const strokeGiven = t.a.stroke ?? t.paint.stroke;
    const strokeAlpha = (t.paint.strokeAlpha ?? 1) * (t.paint.alpha ?? 1);
    const strokeWidth = t.a['stroke-width'] !== undefined ? Number(t.a['stroke-width']) : (t.paint.width ?? 1);
    const outline = strokeGiven && strokeGiven !== 'none' && strokeWidth > 0 && strokeAlpha > 0 ? {color: withAlpha(strokeGiven, strokeAlpha), width: strokeWidth * k} : undefined;
    const size = n(t.a['font-size'], 16);
    // The entities an SVG writer escapes, as the canvas reader decodes them (&amp; last).
    const value = content
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#0*39;|&apos;/g, "'")
        .replace(/&amp;/g, '&')
        // White space as SVG reads it: spaces, tabs and line breaks collapsed, a no-break space kept.
        .replace(/[ \t\r\n]+/g, ' ')
        .replace(/^ | $/g, '');
    const w = textWidth(value, size);
    const anchor = t.a['text-anchor'] ?? 'start';
    const x = n(t.a.x) + (anchor === 'start' ? w / 2 : anchor === 'end' ? -w / 2 : 0);
    const y = n(t.a.y) - size * middleEm();
    const [px, py] = apply(t.matrix, x, y);
    const filled = given !== 'none' && alpha > 0;
    if (!filled) {
        if (!outline) return;
        // An outline drawn as a text of its own over the filled one (the building blocks' way): it goes
        // on that text when there is one in the same place, or stands alone with transparent letters.
        const under = [...parts].reverse().find((p): p is Extract<GlyphPart, {text: string}> => 'text' in p && p.text === value && Math.abs(p.x - round(px)) < 0.5 && Math.abs(p.y - round(py)) < 0.5);
        if (under) {
            under.outline = outline;
            return;
        }
    }
    const fill = filled ? withAlpha(given, alpha) : 'rgba(0,0,0,0)';
    // Only text the renderer places outside the frame (amplifiers, the exercise letter) is a label on
    // the map with a halo; text drawn in the symbol (a modifier's letters, a text icon) has none.
    // A serif face (US Supply Class II's numerals) stays serif; the engine's label font is sans-serif.
    const serif = /^\s*(?:serif|['"]?times)/i.test(t.a['font-family'] ?? '');
    parts.push({
        text: value,
        x: round(px),
        y: round(py),
        size: size * k,
        color: fill,
        weight: weightOf(t.paint.weight ?? t.a['font-weight']),
        ...(outline ? {outline} : {}),
        ...(serif ? {serif: true} : {}),
        ...(t.a['data-halo'] === 'true' ? {} : {halo: false}),
        // A column's text starts or ends on one edge (text-anchor): kept, so a renderer that measures the
        // letters meets it with every line, where the estimated center leaves the column ragged. Not under a
        // turn or a mirror, which the engine's text does not take.
        ...(anchor !== 'middle' && t.matrix[1] === 0 && t.matrix[2] === 0 && t.matrix[0] > 0 ? {edge: {align: anchor === 'end' ? 'end' : 'start', x: round(apply(t.matrix, n(t.a.x), y)[0])}} : {}),
    });
}

const round = (v: number) => Math.round(v * 100) / 100;

/** SVG's stroke-linecap as the engine takes it; SVG's default is butt. */
const capOf = (v: string | undefined): 'butt' | 'round' | 'square' => (v === 'round' || v === 'square' ? v : 'butt');
/** SVG's stroke-linejoin as the engine takes it; SVG's default is miter (miter-clip and arcs draw as miter). */
const joinOf = (v: string | undefined): 'miter' | 'round' | 'bevel' => (v === 'round' || v === 'bevel' ? v : 'miter');
/** SVG's font-weight as a number: normal 400, bold 700, a number as given; bolder and lighter as bold and normal. */
function weightOf(v: string | undefined): number {
    if (!v || v === 'normal' || v === 'lighter') return 400;
    if (v === 'bold' || v === 'bolder') return 700;
    const w = Number(v);
    return Number.isFinite(w) && w >= 1 && w <= 1000 ? w : 400;
}

let middle: number | undefined;
/**
 * Where the renderers center a text, in ems above its baseline: they draw glyph text with the canvas's
 * `middle` baseline, which lies where the browser's font puts it (0.28 em above the baseline for the
 * sans-serif tested here, not the 0.35 em box middle assumed before, which put every letter 2 px high).
 * Measured once the way they draw it; 0.35 where there is no canvas to ask.
 */
function middleEm(): number {
    if (middle !== undefined) return middle;
    middle = 0.35;
    try {
        const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(1, 1) : typeof document !== 'undefined' ? document.createElement('canvas') : undefined;
        const ctx = canvas?.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null | undefined;
        if (ctx) {
            ctx.font = '400 100px sans-serif';
            ctx.textBaseline = 'middle';
            const below = ctx.measureText('H').actualBoundingBoxDescent;
            if (below > 5 && below < 60) middle = below / 100;
        }
    } catch {
        // No canvas: the em box's middle.
    }
    return middle;
}
