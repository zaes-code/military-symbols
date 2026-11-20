/**
 * The dynamic graphic amplifiers measured on the map (5.3.7.13): area of uncertainty (AH), dead
 * reckoning trailer (AI) and pairing line (AK). Their sizes are distances on the ground, so they are
 * painted in map units under the symbol (the painter's underlay), not into its picture.
 */
import {toMercator, type Paint, type ProjectedPosition} from '@zaes/symbology-engine';
import type {AreaOfUncertainty, DeadReckoningTrailer, PairingLine} from '../amplifiers.js';

/** Line weight and dots, in CSS pixels. */
const WIDTH_PX = 2;
/** "A series of uniformly sized and shaped dots" (5.3.7.13.2). */
const DOTS_PX = [2, 4] as const;
const ELLIPSE_STEPS = 72;

const finite = (...v: unknown[]) => v.every((x) => typeof x === 'number' && Number.isFinite(x));
const lonLat = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && finite(v[0], v[1]) && Math.abs(v[1] as number) <= 85;
const color = (v: unknown) => (typeof v === 'string' && v.trim() ? {color: v} : {});

/** AH as saved, or undefined when it is not one the painter can draw. */
export function cleanAreaOfUncertainty(v: unknown): AreaOfUncertainty | undefined {
    if (!v || typeof v !== 'object') return undefined;
    const a = v as Record<string, unknown>;
    if (a.shape === 'ellipse' && finite(a.semiMajor, a.semiMinor, a.orientation) && (a.semiMajor as number) > 0 && (a.semiMinor as number) > 0) {
        return {shape: 'ellipse', semiMajor: a.semiMajor as number, semiMinor: a.semiMinor as number, orientation: a.orientation as number, ...color(a.color)};
    }
    if (a.shape === 'box' && finite(a.length, a.width, a.orientation) && (a.length as number) > 0 && (a.width as number) > 0) {
        return {shape: 'box', length: a.length as number, width: a.width as number, orientation: a.orientation as number, ...color(a.color)};
    }
    if (a.shape === 'bearing' && finite(a.bearing, a.range) && (a.range as number) > 0 && (a.error === undefined || (finite(a.error) && (a.error as number) >= 0 && (a.error as number) < 90))) {
        return {shape: 'bearing', bearing: a.bearing as number, range: a.range as number, ...(a.error ? {error: a.error as number} : {}), ...color(a.color)};
    }
    return undefined;
}

/** AI as saved, or undefined. */
export function cleanTrailer(v: unknown): DeadReckoningTrailer | undefined {
    if (!v || typeof v !== 'object') return undefined;
    const a = v as Record<string, unknown>;
    if (a.shape === 'line' && lonLat(a.from)) return {shape: 'line', from: [a.from[0], a.from[1]], ...color(a.color)};
    if (a.shape === 'circle' && finite(a.radius) && (a.radius as number) > 0) return {shape: 'circle', radius: a.radius as number, ...color(a.color)};
    return undefined;
}

/** AK as saved, or undefined. */
export function cleanPairingLine(v: unknown): PairingLine | undefined {
    if (!v || typeof v !== 'object') return undefined;
    const a = v as Record<string, unknown>;
    if (!lonLat(a.to)) return undefined;
    const target = typeof a.target === 'string' && a.target.trim() ? {target: a.target} : {};
    return {to: [a.to[0], a.to[1]], ...target, ...(a.dotted === true ? {dotted: true} : {}), ...color(a.color)};
}

/**
 * The marks of AH, AI and AK for a symbol at `at` (projected), whose frame's center is `center`
 * (projected; a headquarters stands above its location). Ground meters become projected meters by
 * the Mercator scale at the symbol's latitude, which holds over any area of uncertainty's size.
 */
export function dynamicAmplifierPaints(
    amplifiers: {readonly AH?: AreaOfUncertainty; readonly AI?: DeadReckoningTrailer; readonly AK?: PairingLine},
    at: ProjectedPosition,
    center: ProjectedPosition,
    latitude: number,
    /** Where the pairing line ends, projected: its linked symbol's frame center; default `to`. */
    pairedEnd?: ProjectedPosition,
): Paint[] {
    const k = 1 / Math.cos((latitude * Math.PI) / 180);
    // A point `d` ground meters from `from` toward `bearing` degrees from north.
    const toward = (from: ProjectedPosition, bearing: number, d: number): ProjectedPosition => {
        const r = (bearing * Math.PI) / 180;
        return [from[0] + Math.sin(r) * d * k, from[1] + Math.cos(r) * d * k];
    };
    const stroke = (color: string | undefined, dotted: boolean) => ({color: color ?? '#000000', widthPx: WIDTH_PX, ...(dotted ? {dashPx: DOTS_PX} : {})});
    const line = (coordinates: ProjectedPosition[], color: string | undefined, dotted = false): Paint => ({role: 'decoration', geometry: {type: 'LineString', coordinates}, stroke: stroke(color, dotted)});
    const ring = (coordinates: ProjectedPosition[], color: string | undefined, dotted = false): Paint => ({role: 'decoration', geometry: {type: 'Polygon', coordinates: [[...coordinates, coordinates[0]]]}, stroke: stroke(color, dotted)});
    const circle = (c: ProjectedPosition, a: number, b: number, orientation: number): ProjectedPosition[] => {
        const r = (orientation * Math.PI) / 180;
        // The major axis along the orientation, the minor across it.
        const u = [Math.sin(r), Math.cos(r)];
        const v = [Math.cos(r), -Math.sin(r)];
        return Array.from({length: ELLIPSE_STEPS}, (_, i) => {
            const t = (i / ELLIPSE_STEPS) * 2 * Math.PI;
            const x = a * Math.cos(t), y = b * Math.sin(t);
            return [c[0] + (x * u[0] + y * v[0]) * k, c[1] + (x * u[1] + y * v[1]) * k];
        });
    };
    const out: Paint[] = [];
    const ah = amplifiers.AH;
    if (ah?.shape === 'ellipse') out.push(ring(circle(at, ah.semiMajor, ah.semiMinor, ah.orientation), ah.color));
    else if (ah?.shape === 'box') {
        const half = (p: ProjectedPosition, b: number, d: number) => toward(p, b, d / 2);
        const corners = [
            [1, 1],
            [1, -1],
            [-1, -1],
            [-1, 1],
        ].map(([l, w]) => half(half(at, ah.orientation, l * ah.length), ah.orientation + 90, w * ah.width));
        out.push(ring(corners, ah.color));
    } else if (ah?.shape === 'bearing') {
        // The bearing error lines first, so the solid bearing line draws over them where they meet.
        if (ah.error) for (const side of [-1, 1]) out.push(line([at, toward(at, ah.bearing + side * ah.error, ah.range)], ah.color, true));
        out.push(line([at, toward(at, ah.bearing, ah.range)], ah.color));
    }
    const ai = amplifiers.AI;
    if (ai?.shape === 'line') out.push(line([toMercator([ai.from[0], ai.from[1]]), at], ai.color, true));
    else if (ai?.shape === 'circle') out.push(ring(circle(at, ai.radius, ai.radius, 0), ai.color, true));
    const ak = amplifiers.AK;
    if (ak) out.push(line([center, pairedEnd ?? toMercator([ak.to[0], ak.to[1]])], ak.color, !!ak.dotted));
    return out;
}
