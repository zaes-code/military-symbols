/**
 * The sample page's simulation: up to 30,000 units moving around the National Training Center, updated
 * a few times a second, in a collection of their own (never edited, undone or saved), with the frame rate
 * and the time each update takes. It shows how the map renderers cope with many moving symbols.
 */
import {formatNumericSidc} from '@zaes/sidc';
import {MilitaryCollection} from '@zaes/military-symbols/map';

/** The most units: MapLibre draws at most about 32,000 icons in one tile of one layer. */
export const MAX_UNITS = 30000;

/** Where the units move: the training area around Fort Irwin. */
const AREA = {west: -116.95, east: -116.25, south: 35.05, north: 35.5};

/** A mix of land units, equipment and aircraft in four identities, at a few echelons. */
const CODES: string[] = [];
for (const standardIdentity of ['3', '6', '4', '1'])
    for (const [symbolSet, entityCode, amplifyingDescriptor] of [
        ['10', '121100', '14'],
        ['10', '121102', '15'],
        ['10', '130300', '16'],
        ['10', '163400', '14'],
        ['15', '120101', '00'],
        ['01', '110104', '00'],
    ])
        CODES.push(formatNumericSidc({version: '15', standardIdentity, symbolSet, entityCode, amplifyingDescriptor}));

interface Unit {
    lon: number;
    lat: number;
    /** Degrees a second, east and north. */
    dx: number;
    dy: number;
}

export interface SimulationStats {
    units: number;
    /** Frames drawn in the last second. */
    fps: number;
    /** How long the last update took to apply, in milliseconds. */
    updateMs: number;
}

/** A running simulation: its units' collection, which a map draws, and how to stop it. */
export interface Simulation {
    readonly collection: MilitaryCollection;
    stop(): void;
}

/** Starts `count` units moving, updated `hz` times a second; `onStats` hears the figures once a second. */
export function startSimulation(count: number, hz: number, onStats: (s: SimulationStats) => void): Simulation {
    const n = Math.max(1, Math.min(MAX_UNITS, Math.round(count)));
    let seed = 7;
    const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
    const units: Unit[] = Array.from({length: n}, () => {
        // Faster than life (about half a kilometer to a kilometer and a half a second), so movement shows at
        // the scale of the whole training area; one pace for every kind keeps the picture readable.
        const heading = rnd() * Math.PI * 2;
        const speed = 0.0004 + rnd() * 0.0012;
        return {lon: AREA.west + rnd() * (AREA.east - AREA.west), lat: AREA.south + rnd() * (AREA.north - AREA.south), dx: Math.sin(heading) * speed, dy: Math.cos(heading) * speed};
    });
    const collection = new MilitaryCollection();
    // One load: one change, however many units.
    collection.load({
        type: 'FeatureCollection',
        features: units.map((u, i) => ({type: 'Feature', id: `sim-${i}`, geometry: {type: 'Point', coordinates: [u.lon, u.lat]}, properties: {military: {name: CODES[i % CODES.length]}}})),
    });

    let updateMs = 0;
    const step = 1 / hz;
    const timer = setInterval(() => {
        const t0 = performance.now();
        units.forEach((u, i) => {
            u.lon += u.dx * step * 10;
            u.lat += u.dy * step * 10;
            // Turn back at the edge of the area.
            if (u.lon < AREA.west || u.lon > AREA.east) u.dx = -u.dx;
            if (u.lat < AREA.south || u.lat > AREA.north) u.dy = -u.dy;
            collection.setPoints(`sim-${i}`, [[u.lon, u.lat]]);
        });
        updateMs = performance.now() - t0;
    }, 1000 / hz);

    // Frames counted over each second (a hidden page draws none, and says 0).
    let frames = 0;
    let raf = 0;
    const count_ = () => {
        frames++;
        raf = requestAnimationFrame(count_);
    };
    raf = requestAnimationFrame(count_);
    const report = setInterval(() => {
        onStats({units: n, fps: frames, updateMs: Math.round(updateMs)});
        frames = 0;
    }, 1000);

    return {
        collection,
        stop() {
            clearInterval(timer);
            clearInterval(report);
            cancelAnimationFrame(raf);
            collection.clear();
        },
    };
}
