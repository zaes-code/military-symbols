/**
 * Symbol colors: MIL-STD-2525E Table XV (filled symbols: dark, medium and light ranges) and Table
 * XVI (unfilled symbols), by standard identity. Suspect has its own orange in 2525E; 2525D (Tables XV
 * and XVI), APP-6(E) (Table 1-15) and 2525C draw it in the hostile red.
 */

export type ColorMode = 'light' | 'medium' | 'dark';

type Shades = Readonly<Record<ColorMode, string>>;

/** Table XV, by the SIDC's standard identity digit. */
const FILL: Readonly<Record<string, Shades>> = {
    unknown: {dark: 'rgb(225,220,0)', medium: 'rgb(255,255,0)', light: 'rgb(255,255,128)'},
    friend: {dark: 'rgb(0,107,140)', medium: 'rgb(0,168,220)', light: 'rgb(128,224,255)'},
    neutral: {dark: 'rgb(0,160,0)', medium: 'rgb(0,226,0)', light: 'rgb(170,255,170)'},
    suspect: {dark: 'rgb(255,188,1)', medium: 'rgb(255,217,107)', light: 'rgb(255,229,153)'},
    hostile: {dark: 'rgb(200,0,0)', medium: 'rgb(255,48,49)', light: 'rgb(255,128,128)'},
};

/** Table XVI: the line color of an unfilled symbol. */
const UNFILLED: Readonly<Record<string, string>> = {
    unknown: 'rgb(255,255,0)',
    friend: 'rgb(0,255,255)',
    neutral: 'rgb(0,255,0)',
    suspect: 'rgb(255,188,1)',
    hostile: 'rgb(255,0,0)',
};

/** Which color row of Tables XV and XVI an identity takes; `suspectOrange` false gives suspect the hostile row. */
function colorRow(standardIdentity: string, suspectOrange = true): string {
    switch (standardIdentity) {
        case '2':
        case '3':
            return 'friend';
        case '4':
            return 'neutral';
        case '5':
            return suspectOrange ? 'suspect' : 'hostile';
        case '6':
            return 'hostile';
        default:
            return 'unknown';
    }
}

export function fillColor(standardIdentity: string, mode: ColorMode, suspectOrange = true): string {
    return FILL[colorRow(standardIdentity, suspectOrange)][mode];
}

export function unfilledColor(standardIdentity: string, suspectOrange = true): string {
    return UNFILLED[colorRow(standardIdentity, suspectOrange)];
}

/** Table A-III's standard identities, by name, as a color may be given for each. */
export type IdentityKey = 'pending' | 'unknown' | 'assumedFriend' | 'friend' | 'neutral' | 'suspect' | 'hostile';

/**
 * A color for every symbol, or one per standard identity. An identity left out takes the color of the
 * identity it shares Table XV's row with (pending as unknown, assumed friend as friend), and then the
 * default.
 */
export type IdentityColors = string | Readonly<Partial<Record<IdentityKey, string>>>;

const IDENTITY_KEYS: readonly IdentityKey[] = ['pending', 'unknown', 'assumedFriend', 'friend', 'neutral', 'suspect', 'hostile'];

/** The color `value` gives the SIDC's standard identity digit (position 4), if any. */
export function identityColor(value: IdentityColors | undefined, standardIdentity: string): string | undefined {
    if (value === undefined || typeof value === 'string') return value;
    const own = IDENTITY_KEYS[Number(standardIdentity)];
    return (own && value[own]) ?? value[colorRow(standardIdentity) as IdentityKey];
}

/** The fixed light fills the building blocks draw their frames with; the renderer replaces them. */
export const PART_FRAME_FILLS = ['#80E0FF', '#FFFF80', '#AAFFAA', '#FF8080', '#FFE599', '#FFFF00', '#80E1FF', '#80e1ff', '#8BD6F5', '#faf183'];

/**
 * Table XI: the alternate operational-condition bar's color, by status. Present / fully capable is
 * green, damaged yellow, destroyed red, full to capacity blue.
 */
export const CONDITION_BAR: Readonly<Record<string, string>> = {
    '2': 'rgb(0,255,0)',
    '3': 'rgb(255,255,0)',
    '4': 'rgb(255,0,0)',
    '5': 'rgb(0,168,255)',
};
