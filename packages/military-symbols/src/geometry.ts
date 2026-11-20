/** The bounding octagon in the parts' frame (612 x 792, centered on (306, 396)) and its sectors (5.3.1.2, figure 5). */

/** The octagon's box and center in the parts' frame. */
export const OCTAGON = {x: 182.08, y: 272.08, width: 245.84, height: 244.85, cx: 306, cy: 396};

/** The octagon's vertices. */
export const OCTAGON_VERTICES: readonly (readonly [number, number])[] = [[306, 273], [390.5, 309.5], [427, 396], [390.5, 482.5], [306, 516], [220, 482.5], [183, 396], [220, 309.5]];
/** Sector 1's lower edge and sector 2's upper edge: the main sector lies between them, 0.4L tall. */
export const SECTOR_1_BOTTOM = 347;
export const SECTOR_2_TOP = 445;

export function insideOctagon(x: number, y: number): boolean {
    for (let i = 0; i < OCTAGON_VERTICES.length; i++) {
        const [ax, ay] = OCTAGON_VERTICES[i];
        const [bx, by] = OCTAGON_VERTICES[(i + 1) % OCTAGON_VERTICES.length];
        if ((bx - ax) * (y - ay) - (by - ay) * (x - ax) < 0) return false;
    }
    return true;
}

/**
 * The largest scale at which a `w` x `h` box centered on (cx, cy) stays inside the octagon, between
 * `top` and `bottom`, and no wider or taller than `maxW` and `maxH`.
 */
export function largestFit(w: number, h: number, cx: number, cy: number, top: number, bottom: number, maxW = Infinity, maxH = Infinity): number {
    const fits = (k: number) => {
        const hw = (w * k) / 2;
        const hh = (h * k) / 2;
        if (cy - hh < top || cy + hh > bottom || w * k > maxW || h * k > maxH) return false;
        return [[cx - hw, cy - hh], [cx + hw, cy - hh], [cx + hw, cy + hh], [cx - hw, cy + hh]].every(([px, py]) => insideOctagon(px, py));
    };
    let lo = 0;
    let hi = 4 * Math.max(OCTAGON.width / Math.max(w, 1e-9), OCTAGON.height / Math.max(h, 1e-9));
    for (let i = 0; i < 40; i++) {
        const mid = (lo + hi) / 2;
        if (fits(mid)) lo = mid;
        else hi = mid;
    }
    return lo;
}
