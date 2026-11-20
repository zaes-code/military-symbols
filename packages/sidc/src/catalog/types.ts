/**
 * What kind of drawing an entity is:
 *
 * - `icon`: an icon inside a frame (every framed symbol set);
 * - `frame`: the `000000` Unspecified entity, a frame with no icon;
 * - `point`: a control measure or METOC symbol placed at one anchor point at a fixed screen size;
 * - `multipoint`: a line, an area, or a one-anchor shape sized in map units (a range fan, a circular
 *   target);
 * - `hierarchy`: a heading in the table with nothing of its own to draw.
 */
export type EntityKind = 'icon' | 'frame' | 'point' | 'multipoint' | 'hierarchy';

/** One generated entity row: [symbolSet, code, name, kind, Appendix A geometry, draw rule, icon type]. */
export type EntityRow = readonly [string, string, string, EntityKind, string, string, string];

/** One generated sector-modifier row: [symbolSet or 'common', sector, code, name, category]. */
export type ModifierRow = readonly [string, 1 | 2 | number, string, string, string];

export interface Entity {
    readonly symbolSet: string;
    /** Positions 11–16. */
    readonly code: string;
    /** The name as Appendix A gives it, at its own level (an entity subtype names only itself). */
    readonly name: string;
    /** Names from the entity down to this one, for display: `['Weapon/Weapon System', 'Machine Gun', 'Light']`. */
    readonly path: readonly string[];
    readonly kind: EntityKind;
    /** Appendix A's geometry column (sets 25, 45, 46), where it has one. The draw rule is authoritative. */
    readonly tableGeometry?: 'Point' | 'Line' | 'Area';
    /** The draw rule: Appendix L's for set 25, Appendix M's (its own numbering) for sets 45 and 46. */
    readonly drawRule?: string;
    readonly drawRuleAppendix?: 'L' | 'M';
    /** How the icon fills the frame (Appendices C–K): `Main`, `Main+1`, `Full Octagon` or `Full Frame`. */
    readonly iconType?: string;
    /**
     * Set for an entity APP-6(E) defines and 2525E Change 1 does not: found for an APP-6(E) code, and for a
     * 2525D or APP-6(D) code where 2525D defines it too.
     */
    readonly standard?: 'APP-6E';
}

export interface SectorModifier {
    /** The symbol set, or `common` for Appendix A Tables A-IX and A-X. */
    readonly symbolSet: string;
    readonly sector: 1 | 2;
    /** As the table prints it: two characters, or three for a common modifier (identifier first). */
    readonly code: string;
    readonly name: string;
    readonly category: string;
}
