/**
 * Which frame a numeric SIDC draws with: MIL-STD-2525E Tables I–IV and Appendix A (A.5.3.2 standard
 * identity, A.5.3.4 status, A.5.5.3 frame shape).
 */
import type {NumericSidc} from '@zaes/sidc';

/** The frame family of a standard identity (Table A-III), as the parts key it: unknown, friend, neutral, hostile. */
export type Family = 'unknown' | 'friend' | 'neutral' | 'hostile';

export function familyOf(standardIdentity: string): Family {
    switch (standardIdentity) {
        case '2':
        case '3':
            return 'friend';
        case '4':
            return 'neutral';
        case '5':
        case '6':
            return 'hostile';
        default:
            return 'unknown';
    }
}

/**
 * The family of the frame a symbol is drawn in, which the marks set against the frame follow (full-frame
 * icons, headquarters staff, task force, feint/dummy, echelon, mobility). It is the identity's family
 * (Table A-III) except for the Joker and the Faker (exercise suspect and hostile), whose exercise frames
 * (Table II) are the friend shapes filled orange and red. The unknown dimension has no Joker or Faker
 * frame and draws the hostile one; 2525D's cyberspace frames (set 60) are the hostile diamond. 2525E's
 * Joker and Faker space and air frames are the hostile house (`jokerFakerHouse`).
 */
export function frameFamily(context: string, standardIdentity: string, shape: string | undefined, legacy: boolean, house = false): Family {
    const family = familyOf(standardIdentity);
    if (house || context !== '1' || family !== 'hostile' || !shape || shape === '0' || (legacy && shape === '9')) return family;
    return 'friend';
}

/**
 * Whether a Joker or Faker space or air frame is the hostile house shape: 2525E Change 1 Table II draws
 * them so (the Joker dotted, the Faker solid, the space frame with its black cap), where 2525D Table II and
 * the building blocks draw the friend dome. Only a 2525E code (versions 13 and 15) drawn with 2525E's
 * drawings takes the house; 2525D codes keep the dome 2525D Table II draws. APP-6 codes keep it too: APP-6(E)
 * draws no exercise frames of its own (Annex A Table A-2 gives Joker and Faker for US use only and relates the
 * exercise context to the frames of the MIL-STD-2525 base document, naming no edition).
 */
export function jokerFakerHouse(sidc: NumericSidc, context: string, shape: string | undefined, legacy: boolean): boolean {
    return (
        !legacy &&
        context === '1' &&
        (sidc.standardIdentity === '5' || sidc.standardIdentity === '6') &&
        (shape === '1' || shape === '2') &&
        (sidc.standard === '2525E' || sidc.standard === undefined)
    );
}

/** The digit the full-frame icon variants carry for a family: `_0` unknown, `_1` friend, `_2` neutral, `_3` hostile. */
export const FAMILY_SUFFIX: Record<Family, string> = {unknown: '0', friend: '1', neutral: '2', hostile: '3'};

/** The identity digit the amplifier and HQ parts are keyed by: one per family. */
export const FAMILY_KEY: Record<Family, string> = {unknown: '1', friend: '3', neutral: '4', hostile: '6'};

/**
 * The frame shape a symbol set draws when position 23 is 0 (Table A-LX). Set 25 (control measures)
 * has no frame. Signals intelligence takes the frame of the object's dimension (Appendix J, Table
 * J-I); with none given, it takes the land equipment frame.
 */
export const DEFAULT_FRAME_SHAPE: Readonly<Record<string, string>> = {
    '00': '0',
    '01': '2',
    '02': '2',
    '05': '1',
    '06': '1',
    '10': '3',
    '11': '3',
    '15': '4',
    '20': '5',
    '27': '6',
    '30': 'A',
    '35': '7',
    '36': '7',
    '40': '8',
    '50': '4',
    '60': '9',
};

/**
 * The symbol set whose headquarters, task force and dummy marks fit a frame shape, where one exists. The
 * activity (8) and cyberspace (9) frames are the land unit's outlines (their corner marks aside), and the
 * dismounted individual's (6) are too but for the friend hexagon, whose feint/dummy is drawn for it
 * (`hqSetFor`).
 */
export const HQ_SET_FOR_SHAPE: Readonly<Record<string, string>> = {'1': '05', '2': '01', '3': '10', '4': '15', '5': '20', '6': '10', '7': '35', '8': '10', '9': '10', A: '30'};

/**
 * The headquarters, task force and dummy marks Table VI gives a frame shape, as position 8's bits (1
 * feint/dummy, 2 headquarters, 4 task force), where it gives fewer than all: AB (feint/dummy) for sets 10,
 * 15, 20 and 27, so the dismounted individual takes the dummy alone; S (headquarters staff) "for units,
 * installations and activities" (sets 10, 20, 60) and D (task force) for "a unit or activities symbol",
 * which Table K-II gives cyberspace too, so activities and cyberspace take those two.
 */
export const HQ_FLAGS_FOR_SHAPE: Readonly<Record<string, number>> = {'6': 1, '8': 6, '9': 6};

/** The symbol set keying a frame's headquarters, task force and dummy marks (2525E's drawings). */
export function hqSetFor(shape: string, family: Family): string | undefined {
    return shape === '6' && family === 'friend' ? '27' : HQ_SET_FOR_SHAPE[shape];
}

/**
 * 2525D, APP-6(D) and APP-6(E) split signals intelligence by dimension (2525D Table A-III, APP-6(E) Table
 * A-4): 50 space, 51 air, 52 land equipment, 53 sea surface, 54 subsurface. APP-6(E)'s 64, cyberspace
 * non-unit, takes the land equipment frame and its amplifier placement (APP-6(E) 9.2.3, Table 9-2,
 * Figure 9-3), not the cyberspace unit frame of set 60.
 */
const SIGINT_BY_DIMENSION: Readonly<Record<string, string>> = {'50': '1', '51': '2', '52': '4', '53': 'A', '54': '7', '64': '4'};

/** The frame shape a symbol draws, or undefined for an unframed set. */
export function frameShapeOf(sidc: NumericSidc): string | undefined {
    if (sidc.frameShape && sidc.frameShape !== '0') return sidc.frameShape;
    if (sidc.standard && sidc.standard !== '2525E') return SIGINT_BY_DIMENSION[sidc.symbolSet] ?? DEFAULT_FRAME_SHAPE[sidc.symbolSet];
    return DEFAULT_FRAME_SHAPE[sidc.symbolSet];
}

/**
 * Restricted-target and no-strike contexts (A.5.3.2, values 3–8) draw the frame of their reality,
 * exercise or simulation context, with a mark of their own.
 */
export function baseContext(context: string): {context: string; mark?: 'restricted' | 'no-strike'} {
    const n = Number(context);
    if (n >= 3 && n <= 8) {
        const base = String(Math.floor((n - 3) / 2));
        return {context: base, mark: n % 2 === 1 ? 'restricted' : 'no-strike'};
    }
    return {context: n >= 0 && n <= 2 ? context : '0'};
}

/** Pending, assumed friend and suspect frames are always dashed, so they have no separate planned frame. */
export const ALWAYS_DASHED = new Set(['0', '2', '5']);

/**
 * 2525D: the symbol set whose frame a set draws with (D keys its frames by set, not by shape).
 * Missiles take their dimension's frame, civilians the unit's, mine warfare the subsurface's, and
 * the five signals-intelligence sets their dimension's (50 space, 51 air, 52 land, 53 sea surface,
 * 54 subsurface), and APP-6(E)'s cyberspace non-unit set 64 the land equipment frame. Set 25 has no frame.
 */
export const D_FRAME_SET: Readonly<Record<string, string>> = {
    '00': '00',
    '01': '01',
    '02': '01',
    '05': '05',
    '06': '05',
    '10': '10',
    '11': '10',
    '15': '15',
    '20': '20',
    '27': '27',
    '30': '30',
    '35': '35',
    '36': '35',
    '40': '40',
    '50': '05',
    '51': '01',
    '52': '15',
    '53': '30',
    '54': '35',
    '60': '60',
    '64': '15',
};

/** 2525D: the frame shape each set has, for the amplifier layout (the shape letters of 2525E Table A-LX). */
export const D_FRAME_SHAPE: Readonly<Record<string, string>> = {
    '00': '0',
    '01': '2',
    '02': '2',
    '05': '1',
    '06': '1',
    '10': '3',
    '11': '3',
    '15': '4',
    '20': '5',
    '27': '6',
    '30': 'A',
    '35': '7',
    '36': '7',
    '40': '8',
    '50': '1',
    '51': '2',
    '52': '4',
    '53': 'A',
    '54': '7',
    '60': '9',
    '64': '4',
};
