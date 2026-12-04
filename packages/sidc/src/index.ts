/**
 * @zaes/sidc — symbol identification codes of MIL-STD-2525C, 2525D and 2525E (and APP-6 D/E):
 * read, validate and write them. No dependencies, no DOM, no drawing.
 *
 * @module @zaes/sidc
 */
import {parseLetterSidc, type LetterSidc} from './letter.js';
import {parseNumericSidc, type NumericSidc, type ParseResult} from './numeric.js';

export * from './tables.js';
export {parseNumericSidc, formatNumericSidc, type NumericSidc, type NumericSidcFields, type ParseResult, type Problem} from './numeric.js';
export {parseLetterSidc, CODING_SCHEMES, LETTER_IDENTITIES, BATTLE_DIMENSIONS, LETTER_STATUSES, GRAPHIC_STATUSES, EMERGENCY_STATUSES, ORDERS_OF_BATTLE, GRAPHIC_ORDERS_OF_BATTLE, type LetterSidc} from './letter.js';

export type Sidc = NumericSidc | LetterSidc;

/** Reads any SIDC: starting with a letter is 2525C (15 characters); 20 or 30 digits is numeric. */
export function parseSidc(input: string): ParseResult<Sidc> {
    if (typeof input !== 'string') return parseNumericSidc(input);
    const code = input.trim();
    // A numeric code starts with a digit; a letter code with its coding scheme's letter.
    if (/^[A-Za-z]/.test(code)) return parseLetterSidc(code);
    return parseNumericSidc(code);
}
export {GENC_COUNTRIES, gencCountry} from './genc.js';
