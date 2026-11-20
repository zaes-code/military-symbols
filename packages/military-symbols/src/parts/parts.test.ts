import {PARTS_2525E} from './parts2525e.js';
import {PARTS_2525D} from '@zaes/military-symbols/2525d';
import {listEntities} from '@zaes/sidc/catalog';
import {parsePath} from '@zaes/symbology-engine';

describe('drawing parts', () => {
    it('space the dashes and dots of every dashed and dotted frame evenly, a mark on every corner', () => {
        // scripts/parts/frame-dashes.mjs: each mark is one subpath of the frame's `data-frame-line` path.
        // Uneven, the building blocks put two dots almost on each other at corners (the dotted rectangle)
        // and cut a dash short where a pattern's run met its start (the planned hexagon).
        for (const [name, parts] of [['2525E', PARTS_2525E], ['2525D', PARTS_2525D]] as const) {
            let frames = 0;
            for (const [key, part] of Object.entries(parts)) {
                if (!/^\d_[0-6][0-9A]{1,2}_[01]$/.test(key)) continue;
                expect(part[4], `${name} ${key}`).not.toMatch(/stroke-width="1\d"[^>]*stroke-dasharray|stroke-dasharray[^>]*stroke-width="1\d"/);
                const d = /<path d="([^"]*)"[^>]*data-frame-line/.exec(part[4])?.[1];
                if (!d) continue;
                frames++;
                const marks = parsePath(d).map((s) => {
                    const xs = s.points.map((q) => q[0]);
                    const ys = s.points.map((q) => q[1]);
                    const center = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
                    let around = 0;
                    for (let i = 1; i < s.points.length; i++) around += Math.hypot(s.points[i][0] - s.points[i - 1][0], s.points[i][1] - s.points[i - 1][1]);
                    return {center, around};
                });
                expect(marks.length, `${name} ${key}`).toBeGreaterThan(12);
                // Nearest neighbors: no mark crowds another, none stands apart.
                const near = marks.map((m) => Math.min(...marks.filter((o) => o !== m).map((o) => Math.hypot(o.center[0] - m.center[0], o.center[1] - m.center[1]))));
                const median = [...near].sort((a, b) => a - b)[Math.floor(near.length / 2)];
                expect(Math.min(...near) / median, `${name} ${key} crowded`).toBeGreaterThan(0.7);
                expect(Math.max(...near) / median, `${name} ${key} apart`).toBeLessThan(1.45);
                // No dash cut short: every mark at least as long round as most.
                const arounds = marks.map((m) => m.around).sort((a, b) => a - b);
                expect(arounds[0] / arounds[Math.floor(arounds.length / 2)], `${name} ${key} short mark`).toBeGreaterThan(0.7);
            }
            expect(frames, name).toBeGreaterThan(200);
        }
    });

    it('keep a tenth of a unit of precision under a scale: a drawing in a small coordinate system is not crushed', () => {
        // Enclosed Facility (20 121001) is drawn at scale(100): written to one decimal, it became blobs.
        for (const [name, parts] of [['2525E', PARTS_2525E], ['2525D', PARTS_2525D]] as const) {
            for (const [key, part] of Object.entries(parts)) {
                for (const g of part[4].matchAll(/<g transform="[^"]*scale\((\d+)[^"]*">(.*?)<\/g>/g)) {
                    if (Number(g[1]) < 10) continue;
                    const numbers = [...g[2].matchAll(/ (?:d|points)="([^"]*)"/g)].flatMap((m) => m[1].match(/\d*\.\d+/g) ?? []);
                    const fine = numbers.filter((n) => n.split('.')[1].length > 1).length;
                    expect(fine, `${name} ${key}`).toBeGreaterThan(numbers.length / 4);
                }
            }
        }
    });

    it('space the echelon X marks as 2525E Table V does, one ordinary space apart however many', () => {
        // The building blocks pulled four to six X's together with a negative letter-spacing; in sans-serif
        // they touched, and the map, which reads no letter-spacing, drew them apart.
        for (const [key, part] of Object.entries(PARTS_2525E)) {
            if (/>(X ?){4,}</.test(part[4])) expect(part[4], key).not.toMatch(/letter-spacing/);
        }
    });

    it('space no text by letter-spacing, which the map cannot draw', () => {
        for (const [key, part] of [...Object.entries(PARTS_2525E), ...Object.entries(PARTS_2525D)]) {
            expect(part[4], key).not.toMatch(/letter-spacing/);
        }
    });

    it('anchor every text at its center, so it sits where the plate has it in any font', () => {
        for (const [name, parts] of [['2525E', PARTS_2525E], ['2525D', PARTS_2525D]] as const) {
            const loose = Object.entries(parts).filter(([, p]) => /<text(?![^>]*text-anchor="middle")[^>]*>/.test(p[4]));
            expect(loose.map(([k]) => k), name).toEqual([]);
        }
    });

    it('keep each part box around what the part draws after a plate correction', () => {
        // Corrections move and scale the part's box with its drawing (scripts/parts/supplement-2525e.json).
        const [x, y, w, h, svg] = PARTS_2525E['40110111'];
        expect(svg.startsWith('<g transform="translate(')).toBe(true);
        expect(x).toBeGreaterThan(0);
        expect(y + h).toBeLessThan(792);
        expect(w).toBeGreaterThan(0);
    });

    it('put every point control measure on its anchor (306, 396 in the parts), as its Appendix L template does', () => {
        for (const [name, parts] of [['2525E', PARTS_2525E], ['2525D', PARTS_2525D]] as const) {
            const off = listEntities({symbolSet: '25', kind: 'point'})
                .map((e) => [e.code, parts[`25${e.code}`]] as const)
                .filter(([, p]) => p && ((306 - p[0]) / p[2] < -0.05 || (306 - p[0]) / p[2] > 1.05 || (396 - p[1]) / p[3] < -0.05 || (396 - p[1]) / p[3] > 1.05));
            expect(off.map(([c]) => c), name).toEqual([]);
        }
        // The mission tasks are centered over their location; the Point7 obstacles stand on it.
        const at = (k: string) => {
            const [x, y, w, h] = PARTS_2525E[k];
            return [Math.round(((306 - x) / w) * 100) / 100, Math.round(((396 - y) / h) * 100) / 100];
        };
        expect(at('25340900')).toEqual([0.5, 0.5]);
        expect(at('25281902')).toEqual([0.5, 1]);
        // Brief Contact stands on its triangle's tip; Center of Main Effort hangs from its bar's middle.
        expect(at('25211400')[1]).toBeGreaterThan(0.97);
        expect(at('25130400')).toEqual([0.5, 0.4]);
    });
});
