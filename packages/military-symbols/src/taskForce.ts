/**
 * The task force amplifier around the echelon. MIL-STD-2525E places the echelon (field B) and the task
 * force bracket (field D) in one field over the frame (Figure E-3, "B/D"), the echelon in the innermost box
 * of Figure 13; FM 1-02.2 Table 2-4 sizes the bracket to the echelon it holds. The building blocks draw the
 * two apart, so the bracket is grown to enclose the echelon, its legs still reaching the frame.
 */
import type {Part} from './parts/types.js';

/** Room between the echelon and the inner edge of the bracket's line. */
const CLEARANCE = 8;

const NUMBER = /[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g;

/** The outline of a path as points, curves sampled (absolute and relative commands; arcs as their chord). */
function pathOutline(d: string): [number, number][][] {
    const tokens = d.match(/[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) ?? [];
    const runs: [number, number][][] = [];
    let run: [number, number][] = [];
    let i = 0;
    let cmd = '';
    let [x, y, sx, sy] = [0, 0, 0, 0];
    let [cx, cy] = [0, 0];
    let last = '';
    const next = () => Number(tokens[i++]);
    const isNum = () => i < tokens.length && !/^[A-Za-z]$/.test(tokens[i]);
    const cubic = (x1: number, y1: number, x2: number, y2: number, ex: number, ey: number) => {
        for (let n = 1; n <= 16; n++) {
            const t = n / 16;
            const u = 1 - t;
            run.push([u * u * u * x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * ex, u * u * u * y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * ey]);
        }
    };
    while (i < tokens.length) {
        if (/^[A-Za-z]$/.test(tokens[i])) cmd = tokens[i++];
        else if (!cmd) break;
        const rel = cmd === cmd.toLowerCase();
        const C = cmd.toUpperCase();
        if (C === 'Z') {
            run.push([sx, sy]);
            [x, y] = [sx, sy];
            last = 'Z';
            continue;
        }
        if (!isNum()) continue;
        const px = (v: number) => (rel ? x + v : v);
        const py = (v: number) => (rel ? y + v : v);
        switch (C) {
            case 'M': {
                if (run.length > 1) runs.push(run);
                [x, y] = [px(next()), py(next())];
                [sx, sy] = [x, y];
                run = [[x, y]];
                cmd = rel ? 'l' : 'L';
                break;
            }
            case 'L':
                [x, y] = [px(next()), py(next())];
                run.push([x, y]);
                break;
            case 'H':
                x = rel ? x + next() : next();
                run.push([x, y]);
                break;
            case 'V':
                y = rel ? y + next() : next();
                run.push([x, y]);
                break;
            case 'C':
            case 'S': {
                const [x1, y1] = C === 'C' ? [px(next()), py(next())] : /[CS]/.test(last) ? [2 * x - cx, 2 * y - cy] : [x, y];
                const [x2, y2, ex, ey] = [px(next()), py(next()), px(next()), py(next())];
                cubic(x1, y1, x2, y2, ex, ey);
                [cx, cy, x, y] = [x2, y2, ex, ey];
                break;
            }
            case 'Q':
            case 'T': {
                const [qx, qy] = C === 'Q' ? [px(next()), py(next())] : /[QT]/.test(last) ? [2 * x - cx, 2 * y - cy] : [x, y];
                const [ex, ey] = [px(next()), py(next())];
                cubic(x + (2 / 3) * (qx - x), y + (2 / 3) * (qy - y), ex + (2 / 3) * (qx - ex), ey + (2 / 3) * (qy - ey), ex, ey);
                [cx, cy, x, y] = [qx, qy, ex, ey];
                break;
            }
            case 'A': {
                for (let k = 0; k < 5; k++) next();
                [x, y] = [px(next()), py(next())];
                run.push([x, y]);
                break;
            }
            default:
                i++;
        }
        last = C;
    }
    if (run.length > 1) runs.push(run);
    return runs;
}

const attr = (tag: string, name: string): number => Number(new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1]);

/** The outlines a frame drawing traces (rectangles, polylines and polygons, ellipses and circles, paths). */
function outlines(svg: string): [number, number][][] {
    const out: [number, number][][] = [];
    for (const [tag, name] of svg.matchAll(/<(rect|polyline|polygon|ellipse|circle|path)\b[^>]*>/g)) {
        if (name === 'rect') {
            const [x, y, w, h] = [attr(tag, 'x'), attr(tag, 'y'), attr(tag, 'width'), attr(tag, 'height')];
            out.push([[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]);
        } else if (name === 'polyline' || name === 'polygon') {
            const v = (/\spoints="([^"]*)"/.exec(tag)?.[1].match(NUMBER) ?? []).map(Number);
            const pts: [number, number][] = [];
            for (let k = 0; k + 1 < v.length; k += 2) pts.push([v[k], v[k + 1]]);
            if (name === 'polygon' && pts.length) pts.push(pts[0]);
            out.push(pts);
        } else if (name === 'ellipse' || name === 'circle') {
            const rx = name === 'circle' ? attr(tag, 'r') : attr(tag, 'rx');
            const ry = name === 'circle' ? attr(tag, 'r') : attr(tag, 'ry');
            const [cx, cy] = [attr(tag, 'cx'), attr(tag, 'cy')];
            const pts: [number, number][] = [];
            for (let n = 0; n <= 64; n++) pts.push([cx + rx * Math.cos((n * Math.PI) / 32), cy + ry * Math.sin((n * Math.PI) / 32)]);
            out.push(pts);
        } else out.push(...pathOutline(/\sd="([^"]*)"/.exec(tag)?.[1] ?? ''));
    }
    return out.filter((o) => o.every(([a, b]) => Number.isFinite(a) && Number.isFinite(b)));
}

/** The highest point of a frame's outline at `x`, or undefined where it has none. */
function frameTopAt(frameSvg: string, x: number): number | undefined {
    let top: number | undefined;
    for (const pts of outlines(frameSvg))
        for (let k = 1; k < pts.length; k++) {
            const [[x0, y0], [x1, y1]] = [pts[k - 1], pts[k]];
            if (x < Math.min(x0, x1) || x > Math.max(x0, x1)) continue;
            const y = x0 === x1 ? Math.min(y0, y1) : y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
            if (top === undefined || y < top) top = y;
        }
    return top;
}

/**
 * The inside edges of a frame's outline at `x`: the outline's highest and lowest points there, moved in
 * by half its line. Only the outline (the frame's widest line) counts, not marks drawn beside it.
 */
export function frameInsideAt(frameSvg: string, x: number): {top: number; bottom: number} | undefined {
    const tags = [...frameSvg.matchAll(/<(?:rect|polyline|polygon|ellipse|circle|path)\b[^>]*>/g)].map(([tag]) => ({tag, width: attr(tag, 'stroke-width') || 0}));
    const widest = Math.max(0, ...tags.map(t => t.width));
    if (!widest) return undefined;
    let top: number | undefined;
    let bottom: number | undefined;
    for (const pts of outlines(tags.filter(t => t.width === widest).map(t => t.tag).join('')))
        for (let k = 1; k < pts.length; k++) {
            const [[x0, y0], [x1, y1]] = [pts[k - 1], pts[k]];
            if (x < Math.min(x0, x1) || x > Math.max(x0, x1)) continue;
            const ys = x0 === x1 ? [y0, y1] : [y0 + ((x - x0) / (x1 - x0)) * (y1 - y0)];
            for (const y of ys) {
                if (top === undefined || y < top) top = y;
                if (bottom === undefined || y > bottom) bottom = y;
            }
        }
    return top === undefined || bottom === undefined || top === bottom ? undefined : {top: top + widest / 2, bottom: bottom - widest / 2};
}

const round = (v: number) => Math.round(v * 100) / 100;

/**
 * A task force bracket (a building block: one polyline, leg foot, top corners, leg foot) grown to hold the
 * echelon drawn over the frame, with room on every side; its legs keep their reach into the frame line.
 * Undefined when the bracket is not that polyline, so the caller draws it as it is.
 */
export function bracketAroundEchelon(bracket: Part, echelon: Part, frameSvg: string | undefined): Part | undefined {
    const tag = /^<polyline\b[^>]*\/>$/.exec(bracket[4].trim())?.[0];
    const v = tag ? /\spoints="([^"]*)"/.exec(tag)?.[1].match(NUMBER)?.map(Number) : undefined;
    if (!tag || !v || v.length !== 8) return undefined;
    const [xl, footL, xl2, top, xr, top2, xr2, footR] = v;
    if (xl !== xl2 || xr !== xr2 || top !== top2 || xl >= xr) return undefined;
    const half = (attr(tag, 'stroke-width') || 0) / 2;
    const room = CLEARANCE + half;
    const [ex, ey, ew] = echelon;
    const left = Math.min(xl, ex - room);
    const right = Math.max(xr, ex + ew + room);
    const high = Math.min(top, ey - room);
    // A leg moved sideways meets the frame where the frame's top is, as far into the line as before.
    const foot = (x0: number, f0: number, x: number) => {
        if (x === x0 || !frameSvg) return f0;
        const [was, now] = [frameTopAt(frameSvg, x0), frameTopAt(frameSvg, x)];
        return was === undefined || now === undefined ? f0 : f0 + now - was;
    };
    const [fl, fr] = [round(foot(xl, footL, left)), round(foot(xr, footR, right))];
    const [l, r, t] = [round(left), round(right), round(high)];
    const svg = tag.replace(/\spoints="[^"]*"/, ` points="${l} ${fl} ${l} ${t} ${r} ${t} ${r} ${fr}"`);
    return [round(l - half), round(t - half), round(r - l + 2 * half), round(Math.max(fl, fr) - t + 2 * half), svg];
}

/** Every point a drawing's lines and polylines run through. */
function linePoints(svg: string): [number, number][] {
    const pts: [number, number][] = [];
    for (const [tag] of svg.matchAll(/<line\b[^>]*>/g)) pts.push([attr(tag, 'x1'), attr(tag, 'y1')], [attr(tag, 'x2'), attr(tag, 'y2')]);
    for (const [tag] of svg.matchAll(/<(?:polyline|polygon)\b[^>]*>/g)) {
        const v = (/\spoints="([^"]*)"/.exec(tag)?.[1].match(NUMBER) ?? []).map(Number);
        for (let k = 0; k + 1 < v.length; k += 2) pts.push([v[k], v[k + 1]]);
    }
    return pts.filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b));
}

/**
 * The feint/dummy amplifier (an inverted V over the frame) raised, if need be, until it clears a grown task
 * force bracket with the same room the echelon has; as 5.3.7.4.4.1 lifts it above an unframed symbol so
 * that it overlaps no amplifier. Its shape is kept.
 */
export function dummyAboveBracket(dummy: Part, bracket: Part): Part {
    const pts = linePoints(dummy[4]);
    const corners = linePoints(bracket[4]);
    if (pts.length < 3 || corners.length < 4) return dummy;
    const apex = pts.reduce((a, b) => (b[1] < a[1] ? b : a));
    const left = pts.reduce((a, b) => (b[0] < a[0] ? b : a));
    const right = pts.reduce((a, b) => (b[0] > a[0] ? b : a));
    const side = (end: [number, number], x: number) => (end[0] === apex[0] ? apex[1] : apex[1] + ((x - apex[0]) / (end[0] - apex[0])) * (end[1] - apex[1]));
    const top = Math.min(...corners.map(([, y]) => y));
    const xs = corners.map(([x]) => x);
    const [xl, xr] = [Math.min(...xs), Math.max(...xs)];
    const half = (attr(bracket[4], 'stroke-width') || 0) / 2 + 2.5;
    // How far each side passes below the bracket's top corners, with room between the lines.
    const raise = Math.max(0, side(left, xl) - (top - half - CLEARANCE), side(right, xr) - (top - half - CLEARANCE));
    if (raise <= 0) return dummy;
    const r = round(raise);
    return [dummy[0], round(dummy[1] - r), dummy[2], dummy[3], `<g transform="translate(0,${-r})">${dummy[4]}</g>`];
}
