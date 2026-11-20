/**
 * @zaes/military-symbols/app6b — APP-6(B) (June 2008) letter codes. Call `useAPP6B()` once;
 * `renderSymbol(code, {letterStandard: 'APP-6B'})` then draws a letter code as APP-6(B) codes it.
 *
 * APP-6(B) shares its code structure with 2525B and most of its unit codes, and draws those symbols as
 * 2525B does: they draw with 2525B's glyphs. Its own unit codes for symbols 2525B or 2525C draw under
 * another code are drawn as that code; the rest of its own units as their nearest parent, saying so. Its
 * tactical graphics are coded in two categories (G*T*, G*C*) where 2525B has six: its point graphics
 * are drawn as the 2525B/C point each is; its lines and areas are not drawn here. Everything else (marks,
 * status, amplifiers) is drawn as for 2525B.
 *
 * @module @zaes/military-symbols/app6b
 */
import {registerLetterVariant} from '../2525c/index.js';
import {use2525B, variant2525B} from '../2525b/index.js';
import {APP6B_NAMES, APP6B_POINTS, APP6B_UNIT_EQUIVALENTS, APP6B_UNITS} from './dataApp6b.js';
import {GLYPHS_APP6B, ICONS_APP6B, POINTS_APP6B, UNFRAMED_APP6B} from './glyphsApp6b.js';

export {APP6B_NAMES, APP6B_POINTS, APP6B_UNIT_EQUIVALENTS};

let units: ReadonlySet<string> | undefined;

/** An APP-6(B) letter code as the 2525B/C code of the same symbol, with what could not be kept. */
export function translateAPP6B(code: string): {code: string; problems: string[]} {
    const c = code.trim().toUpperCase();
    const problems: string[] = [];
    if (c.length < 10) return {code, problems};
    const key = c[0] + c[2] + c.slice(4, 10);
    const swap = (to: string) => to[0] + c[1] + to[1] + c[3] + to.slice(2) + c.slice(10);
    if (c[0] === 'G') {
        const to = APP6B_POINTS[key];
        if (to) return {code: swap(to), problems};
        problems.push(`${c.slice(0, 10)} is not an APP-6(B) point graphic (its lines and areas are not drawn here)`);
        return {code, problems};
    }
    if (c[0] === 'S') {
        units ??= new Set(APP6B_UNITS.split(' '));
        if (!units.has(key)) problems.push(`${c.slice(0, 10)} is not an APP-6(B) symbol: drawn as 2525B draws it`);
        const to = APP6B_UNIT_EQUIVALENTS[key];
        return {code: to ? swap(to) : code, problems};
    }
    problems.push(`APP-6(B) has no coding scheme ${c[0]}: drawn as 2525B draws it`);
    return {code, problems};
}

let loaded = false;

/** Loads APP-6(B) letter codes (and 2525B's, 2525C's and 2525D's drawings, which they build on). Idempotent. */
export function useAPP6B(): void {
    use2525B();
    if (loaded) return;
    loaded = true;
    // 2525B's glyphs; what APP-6(B) lacks is said by the translation, not by 2525B's absent lists.
    // Its sea mines and underwater decoys are the mine alone, unframed (Annex D, Appendix 5).
    // Its own drawings, traced from its plates, where they differ from 2525B's (glyphsApp6b.ts).
    const b = variant2525B();
    registerLetterVariant('APP-6B', {
        icons: {...b.icons, ...ICONS_APP6B},
        points: {...b.points, ...POINTS_APP6B},
        glyphs: {...b.glyphs, ...GLYPHS_APP6B},
        absentIcons: new Set(),
        absentPoints: new Set(),
        translate: translateAPP6B,
        unframedMines: true,
        unframedKeys: UNFRAMED_APP6B,
    });
}

/** APP-6(B)'s name for a letter code's symbol, if APP-6(B) defines it. */
export function app6bName(code: string): string | undefined {
    const c = code.trim().toUpperCase();
    return APP6B_NAMES[c[0] + c[2] + c.slice(4, 10)];
}
