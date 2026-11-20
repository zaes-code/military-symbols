/**
 * The fixed code tables of the numeric SIDC, transcribed from MIL-STD-2525E Change 1, Appendix A.
 * Each table names its source so a reviewer can check it against the standard line by line.
 * The entity and modifier tables (A-XI onward) are generated, not typed here.
 */

/** A code value and what the standard calls it. */
export interface CodeEntry<V extends string = string> {
    readonly value: V;
    readonly name: string;
}

/** The standard a numeric SIDC's version (positions 1–2) belongs to. */
export type NumericStandard = '2525D' | '2525E' | 'APP-6D' | 'APP-6E';

export interface VersionEntry extends CodeEntry {
    readonly standard: NumericStandard;
    /** The edition's release, as Table A-I gives it. */
    readonly released: string;
}

/**
 * Table A-I, Version. Value 10 is shared by 2525D and APP-6(D)(1), which the standard says carry
 * the same versioning; `standard` gives the US one. 12, APP-6(D)(2), was withdrawn but codes
 * carrying it may still exist. 17–3F are reserved.
 */
export const VERSIONS: readonly VersionEntry[] = [
    {value: '10', name: 'MIL-STD-2525D / APP-06(D)(1)', standard: '2525D', released: 'June 2014'},
    {value: '11', name: 'MIL-STD-2525D(1)', standard: '2525D', released: '2018-08-02'},
    {value: '12', name: 'APP-06(D)(2)', standard: 'APP-6D', released: 'Withdrawn'},
    {value: '13', name: 'MIL-STD-2525E', standard: '2525E', released: '2022-12-31'},
    {value: '14', name: 'APP-06(E)(1)', standard: 'APP-6E', released: 'October 2023'},
    {value: '15', name: 'MIL-STD-2525E(1)', standard: '2525E', released: '2025-03-02'},
    {value: '16', name: 'APP-06(E)(2)', standard: 'APP-6E', released: '2025-10-14'},
];

/** Table A-II, first position: the context. */
export const CONTEXTS: readonly CodeEntry[] = [
    {value: '0', name: 'Reality'},
    {value: '1', name: 'Exercise'},
    {value: '2', name: 'Simulation'},
    {value: '3', name: 'Restricted Target – Reality'},
    {value: '4', name: 'No-Strike Entity – Reality'},
    {value: '5', name: 'Restricted Target – Exercise'},
    {value: '6', name: 'No-Strike Entity – Exercise'},
    {value: '7', name: 'Restricted Target – Simulation'},
    {value: '8', name: 'No-Strike Entity – Simulation'},
];

/** The four frame families of Table A-III. */
export type StandardIdentityGroup = 'Unknown' | 'Friend' | 'Neutral' | 'Hostile';

export interface StandardIdentityEntry extends CodeEntry {
    /** Table A-III: which frame family the identity draws with. */
    readonly group: StandardIdentityGroup;
}

/** Table A-II, second position: the standard identity, with its Table A-III group. */
export const STANDARD_IDENTITIES: readonly StandardIdentityEntry[] = [
    {value: '0', name: 'Pending', group: 'Unknown'},
    {value: '1', name: 'Unknown', group: 'Unknown'},
    {value: '2', name: 'Assumed Friend', group: 'Friend'},
    {value: '3', name: 'Friend', group: 'Friend'},
    {value: '4', name: 'Neutral', group: 'Neutral'},
    {value: '5', name: 'Suspect/Joker', group: 'Hostile'},
    {value: '6', name: 'Hostile/Faker', group: 'Hostile'},
];

/** Table A-IV, Symbol sets (2525E). 2525D's 51–54 are not here: E folded them into 50. */
export const SYMBOL_SETS: readonly CodeEntry[] = [
    {value: '00', name: 'Unknown'},
    {value: '01', name: 'Air'},
    {value: '02', name: 'Air Missile'},
    {value: '05', name: 'Space'},
    {value: '06', name: 'Space Missile'},
    {value: '10', name: 'Land Unit'},
    {value: '11', name: 'Land Civilian Unit/Organization'},
    {value: '15', name: 'Land Equipment'},
    {value: '20', name: 'Land Installation'},
    {value: '25', name: 'Control Measures and Planning Symbols'},
    {value: '27', name: 'Dismounted Individuals'},
    {value: '30', name: 'Sea Surface'},
    {value: '35', name: 'Sea Subsurface'},
    {value: '36', name: 'Mine Warfare'},
    {value: '40', name: 'Activities'},
    {value: '45', name: 'Atmospheric'},
    {value: '46', name: 'Oceanographic'},
    {value: '47', name: 'Meteorological Space'},
    {value: '50', name: 'Signals Intelligence'},
    {value: '60', name: 'Cyberspace - Virtual'},
];

/** 2525D's signals-intelligence sets (2525D Table A-III), accepted as 2525D input only. */
export const SYMBOL_SETS_2525D_ONLY: readonly CodeEntry[] = [
    {value: '50', name: 'Signals Intelligence – Space'},
    {value: '51', name: 'Signals Intelligence – Air'},
    {value: '52', name: 'Signals Intelligence – Land'},
    {value: '53', name: 'Signals Intelligence – Surface'},
    {value: '54', name: 'Signals Intelligence – Subsurface'},
];

/**
 * APP-6(E)'s own set (APP-6(E) Edition E Version 2, Table A-4), accepted as APP-6(E) input only. APP-6(E)
 * also keeps the five signals-intelligence sets 50-54 of 2525D (above), where 2525E has the single set 50.
 */
export const SYMBOL_SETS_APP6E_ONLY: readonly CodeEntry[] = [{value: '64', name: 'Cyberspace – Non Unit'}];

/** Table A-VI, Status. The same position may carry an operational condition instead (A.5.3.4.1). */
export const STATUSES: readonly CodeEntry[] = [
    {value: '0', name: 'Present'},
    {value: '1', name: 'Planned/Anticipated/Suspect'},
    {value: '2', name: 'Present/Fully capable'},
    {value: '3', name: 'Present/Damaged'},
    {value: '4', name: 'Present/Destroyed'},
    {value: '5', name: 'Present/Full to capacity'},
];

/** Table A-VII, Headquarters/task force/dummy: three flags, one digit. */
export const HQ_TF_DUMMY: readonly CodeEntry[] = [
    {value: '0', name: 'Unknown'},
    {value: '1', name: 'Feint/Decoy/Dummy'},
    {value: '2', name: 'Headquarters'},
    {value: '3', name: 'Feint/Dummy Headquarters'},
    {value: '4', name: 'Task Force'},
    {value: '5', name: 'Feint/Dummy Task Force'},
    {value: '6', name: 'Task Force Headquarters'},
    {value: '7', name: 'Feint/Dummy Task Force Headquarters'},
];

export type AmplifierKind = 'none' | 'echelon' | 'mobility' | 'towedArray' | 'leadership';

export interface AmplifierEntry extends CodeEntry {
    readonly kind: AmplifierKind;
}

/** Table A-VIII, Amplifying descriptor (positions 9–10): echelon, mobility, towed array or leadership. */
export const AMPLIFYING_DESCRIPTORS: readonly AmplifierEntry[] = [
    {value: '00', name: 'Unknown', kind: 'none'},
    {value: '11', name: 'Team/Crew', kind: 'echelon'},
    {value: '12', name: 'Squad', kind: 'echelon'},
    {value: '13', name: 'Section', kind: 'echelon'},
    {value: '14', name: 'Platoon/Detachment', kind: 'echelon'},
    {value: '15', name: 'Company/Battery/Troop', kind: 'echelon'},
    {value: '16', name: 'Battalion/Squadron', kind: 'echelon'},
    {value: '17', name: 'Regiment/Group', kind: 'echelon'},
    {value: '18', name: 'Brigade', kind: 'echelon'},
    {value: '21', name: 'Division', kind: 'echelon'},
    {value: '22', name: 'Corps/MEF', kind: 'echelon'},
    {value: '23', name: 'Army', kind: 'echelon'},
    {value: '24', name: 'Army Group/Front', kind: 'echelon'},
    {value: '25', name: 'Region/Theater', kind: 'echelon'},
    {value: '26', name: 'Command', kind: 'echelon'},
    {value: '31', name: 'Wheeled limited cross country', kind: 'mobility'},
    {value: '32', name: 'Wheeled cross country', kind: 'mobility'},
    {value: '33', name: 'Tracked', kind: 'mobility'},
    {value: '34', name: 'Wheeled and tracked combination', kind: 'mobility'},
    {value: '35', name: 'Towed', kind: 'mobility'},
    {value: '36', name: 'Rail', kind: 'mobility'},
    {value: '37', name: 'Pack animals', kind: 'mobility'},
    {value: '41', name: 'Over-snow (prime mover)', kind: 'mobility'},
    {value: '42', name: 'Sled', kind: 'mobility'},
    {value: '51', name: 'Barge', kind: 'mobility'},
    {value: '52', name: 'Amphibious', kind: 'mobility'},
    {value: '61', name: 'Short towed array', kind: 'towedArray'},
    {value: '62', name: 'Long towed array', kind: 'towedArray'},
    {value: '71', name: 'Leader Individual', kind: 'leadership'},
];

/** Table A-LX, Frame shape (position 23): overrides the frame the symbol set would draw. */
export const FRAME_SHAPES: readonly CodeEntry[] = [
    {value: '0', name: 'Unknown'},
    {value: '1', name: 'Space'},
    {value: '2', name: 'Air'},
    {value: '3', name: 'Land Unit'},
    {value: '4', name: 'Land Equipment'},
    {value: '5', name: 'Land Installation'},
    {value: '6', name: 'Dismounted Individuals'},
    {value: '7', name: 'Sea Subsurface'},
    {value: '8', name: 'Activity/Event'},
    {value: '9', name: 'Cyberspace'},
    {value: 'A', name: 'Sea Surface'},
];

/** Looks a value up in one of the tables above. */
export function lookup<E extends CodeEntry>(table: readonly E[], value: string): E | undefined {
    return table.find((e) => e.value === value);
}
