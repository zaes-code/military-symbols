/**
 * @zaes/military-symbols/2525b — MIL-STD-2525B (Change 2) letter codes, drawn with 2525B's own glyphs.
 * Call `use2525B()` once; `renderSymbol(code, {letterStandard: '2525B'})` then draws a letter code as
 * 2525B does. Without `letterStandard`, a letter code is read as 2525C.
 *
 * 2525B and 2525C share their code structure and fonts; 2525B maps some codes to other glyphs (its air
 * control points and mission tasks), has a few codes 2525C dropped (submarine station, ASW submarine,
 * dangerous wreck) and lacks the codes 2525C added (emergency management, most stability operations):
 * those are drawn as 2525C draws them, and say so. It draws its sea mines, decoy and diver with no frame,
 * its space frames without 2525C's black top, the installation indicator only for a code with H in
 * position 11, and uncertainty by question marks (a "?" beside an assumed friend's or suspect's frame,
 * centered in a pending one) where 2525C draws a black and white outline. Everything else (marks, status, amplifiers) is drawn as for 2525C, through the 2525D code
 * the letter code converts to.
 *
 * @module @zaes/military-symbols/2525b
 */
import {registerLetterVariant, use2525C, type LetterVariant} from '../2525c/index.js';
import {GRAPHICS_2525B, UNFRAMED_2525B, UNITS_2525B} from './codes2525b.js';
import {GLYPHS_2525B, ICONS_2525B, ICONS_2525B_ABSENT, POINTS_2525B, POINTS_2525B_ABSENT} from './parts2525b.js';

export {GLYPHS_2525B, ICONS_2525B, POINTS_2525B};

let loaded = false;

/** Loads 2525B letter codes (and 2525C's and 2525D's drawings, which they build on). Idempotent. */
export function use2525B(): void {
    use2525C();
    if (loaded) return;
    loaded = true;
    registerLetterVariant('2525B', variant2525B());
}

let variant: LetterVariant | undefined;
/** 2525B's tables as a letter variant (APP-6(B) draws with them too). */
export function variant2525B(): LetterVariant {
    variant ??= {
        icons: ICONS_2525B,
        points: POINTS_2525B,
        glyphs: GLYPHS_2525B,
        absentIcons: new Set(ICONS_2525B_ABSENT.split(' ')),
        absentPoints: new Set(POINTS_2525B_ABSENT.split(' ')),
        // What 2525B Change 2 itself defines and how it draws it (codes2525b.ts, read from the standard).
        defined: new Set(`${UNITS_2525B} ${GRAPHICS_2525B}`.split(' ')),
        unframed: UNFRAMED_2525B,
        spaceAsAir: true,
        installationIndicator: true,
        questionMarks: true,
    };
    return variant;
}
