/** The drawing sets: 2525E's built in, 2525D's added by `use2525D()` from `/2525d`. */
import {PARTS_2525E} from './parts/parts2525e.js';
import type {Part} from './parts/types.js';

export const PART_SETS: Partial<Record<'2525E' | '2525D', Readonly<Record<string, Part>>>> = {'2525E': PARTS_2525E};

/** Adds a standard's drawings (the `/2525d` entry calls this). */
export function registerPartSet(standard: '2525D', parts: Readonly<Record<string, Part>>): void {
    PART_SETS[standard] = parts;
}
