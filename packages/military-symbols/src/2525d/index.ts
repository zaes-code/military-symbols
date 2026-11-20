/**
 * @zaes/military-symbols/2525d — MIL-STD-2525D's drawings, for codes of 2525D (versions 10 and 11)
 * and APP-6(D). A separate entry, about as large as 2525E's drawings, so a host drawing only 2525E
 * does not carry it. Call `use2525D()` once; `renderSymbol` then draws 2525D codes with them.
 *
 * @module @zaes/military-symbols/2525d
 */
import {registerPartSet} from '../render.js';
import {PARTS_2525D} from './parts2525d.js';

export {PARTS_2525D};

/** Loads 2525D's drawings into `renderSymbol`. Idempotent. */
export function use2525D(): void {
    registerPartSet('2525D', PARTS_2525D);
}
