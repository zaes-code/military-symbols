/**
 * @zaes/sidc/catalog — what every 2525E Change 1 code means: entity names and hierarchy, what kind of
 * drawing each is, its draw rule or icon type, and every sector modifier; and the entities APP-6(E) adds.
 *
 * A separate entry so that reading a code does not cost the ~175 KB of tables.
 *
 * @module @zaes/sidc/catalog
 */
import {parseSidc} from '../index.js';
import type {NumericSidc} from '../numeric.js';
import {ENTITIES_2525E, MODIFIERS_2525E} from './data2525e.js';
import {APP6E_IN_2525D, ENTITIES_APP6E} from './dataApp6e.js';
import {ENTITIES_2525D, MODIFIERS_2525D} from './data2525d.js';
import type {Entity, EntityKind, EntityRow, ModifierRow, SectorModifier} from './types.js';

export type {Entity, EntityKind, SectorModifier} from './types.js';

let entities: Map<string, Entity> | undefined;
let app6eEntities: Map<string, Entity> | undefined;
let modifiers: Map<string, SectorModifier> | undefined;

const entityKey = (symbolSet: string, code: string) => `${symbolSet}:${code}`;
const modifierKey = (symbolSet: string, sector: number, code: string) => `${symbolSet}:${sector}:${code}`;

function entityIndex(): Map<string, Entity> {
    return (entities ??= indexRows(ENTITIES_2525E, new Map(ENTITIES_2525E.map((r) => [entityKey(r[0], r[1]), r]))));
}

/** APP-6(E)'s own entities, named under their headings in either table. */
function app6eIndex(): Map<string, Entity> {
    const all = new Map<string, EntityRow>([...ENTITIES_2525E, ...ENTITIES_APP6E].map((r) => [entityKey(r[0], r[1]), r]));
    return (app6eEntities ??= new Map([...indexRows(ENTITIES_APP6E, all)].map(([k, e]) => [k, {...e, standard: 'APP-6E' as const}])));
}

function indexRows(own: readonly EntityRow[], rows: ReadonlyMap<string, EntityRow>): Map<string, Entity> {
    const index = new Map<string, Entity>();
    for (const [symbolSet, code, name, kind, geometry, drawRule, iconType] of own) {
        const key = entityKey(symbolSet, code);
        const path: string[] = [];
        const entity = rows.get(entityKey(symbolSet, code.slice(0, 2) + '0000'));
        const type = rows.get(entityKey(symbolSet, code.slice(0, 4) + '00'));
        if (code !== '000000') {
            if (entity && entity[1] !== code) path.push(entity[2]);
            if (type && type[1] !== code && type[1] !== entity?.[1]) path.push(type[2]);
        }
        path.push(name);
        index.set(key, {
            symbolSet,
            code,
            name,
            path,
            kind,
            ...(geometry ? {tableGeometry: geometry as Entity['tableGeometry']} : {}),
            ...(drawRule ? {drawRule, drawRuleAppendix: symbolSet === '45' || symbolSet === '46' ? ('M' as const) : ('L' as const)} : {}),
            ...(iconType ? {iconType} : {}),
        });
    }
    return index;
}

function modifierIndex(): Map<string, SectorModifier> {
    if (modifiers) return modifiers;
    modifiers = new Map(
        MODIFIERS_2525E.map(([symbolSet, sector, code, name, category]: ModifierRow) => [
            modifierKey(symbolSet, sector, code),
            {symbolSet, sector: sector as 1 | 2, code, name, category},
        ]),
    );
    return modifiers;
}

/**
 * The entity a symbol set and positions 11–16 name, or undefined if 2525E Change 1 has none. For an APP-6(E)
 * code (`standard` 'APP-6E', as `parseSidc` reads versions 14 and 16), also the entities APP-6(E) adds; for a
 * 2525D or APP-6(D) code ('2525D', 'APP-6D'), those of them 2525D defines as well, with 2525D's own name and path.
 */
export function getEntity(symbolSet: string, code: string, standard?: string): Entity | undefined {
    const key = entityKey(symbolSet, code);
    const own = entityIndex().get(key);
    if (own || !standard) return own;
    if (standard === 'APP-6E') return app6eIndex().get(key);
    if (standard === '2525D' || standard === 'APP-6D') return in2525DIndex().get(key);
    return undefined;
}

let shared2525D: Map<string, Entity> | undefined;

/** The APP-6(E) additions 2525D defines too, with 2525D's own names and paths. */
function in2525DIndex(): Map<string, Entity> {
    if (shared2525D) return shared2525D;
    shared2525D = new Map();
    for (const [setCode, path] of Object.entries(APP6E_IN_2525D)) {
        const key = entityKey(setCode.slice(0, 2), setCode.slice(2));
        const e = app6eIndex().get(key);
        if (e) shared2525D.set(key, {...e, name: path[path.length - 1]!, path: [...path]});
    }
    return shared2525D;
}

/** Every entity, in the standard's order, optionally of one symbol set or kind. */
export function listEntities(filter: {symbolSet?: string; kind?: EntityKind} = {}): Entity[] {
    return [...entityIndex().values()].filter((e) => (!filter.symbolSet || e.symbolSet === filter.symbolSet) && (!filter.kind || e.kind === filter.kind));
}

/**
 * The sector modifier a code names. `identifier` is SIDC position 21 (sector 1) or 22 (sector 2):
 * '0' looks in the symbol set's own table, anything else in the common table (A-IX, A-X), whose
 * codes are the identifier followed by the two modifier positions.
 */
export function getSectorModifier(symbolSet: string, sector: 1 | 2, code: string, identifier = '0'): SectorModifier | undefined {
    return identifier === '0' ? modifierIndex().get(modifierKey(symbolSet, sector, code)) : modifierIndex().get(modifierKey('common', sector, identifier + code));
}

/** The sector modifiers of one symbol set (or `common`), in the standard's order. */
export function listSectorModifiers(symbolSet: string, sector: 1 | 2): SectorModifier[] {
    return [...modifierIndex().values()].filter((m) => m.symbolSet === symbolSet && m.sector === sector);
}

export interface SidcDescription {
    readonly entity?: Entity;
    readonly sector1?: SectorModifier;
    readonly sector2?: SectorModifier;
    /** Codes in positions 11–20 that 2525E Change 1 does not define. */
    readonly problems: readonly string[];
}

let entities2525D: Map<string, Entity> | undefined;
let modifiers2525D: Map<string, SectorModifier> | undefined;

/** 2525D's own entities, with 2525E's kind and drawing data where 2525E has the same code. */
function entityIndex2525D(): Map<string, Entity> {
    if (entities2525D) return entities2525D;
    entities2525D = new Map();
    for (const [symbolSet, code, joined] of ENTITIES_2525D) {
        const path = joined.split(' › ');
        // 2525D's signals-intelligence sets 51-54 are 2525E's set 50.
        const e = entityIndex().get(entityKey(/^5[1-4]$/.test(symbolSet) ? '50' : symbolSet, code));
        const base: Entity = e ?? {symbolSet, code, name: '', path: [], kind: code === '000000' ? 'frame' : 'icon'};
        entities2525D.set(entityKey(symbolSet, code), {...base, symbolSet, code, name: path[path.length - 1]!, path});
    }
    return entities2525D;
}

function modifierIndex2525D(): Map<string, SectorModifier> {
    return (modifiers2525D ??= new Map(
        MODIFIERS_2525D.map(([symbolSet, sector, code, name, category]) => [modifierKey(symbolSet, sector, code), {symbolSet, sector: sector as 1 | 2, code, name, category}]),
    ));
}

/**
 * What positions 11–20 of a 2525D/E code mean: by 2525D's own tables for a 2525D or APP-6(D) code
 * (versions 10–12), by 2525E Change 1's otherwise. A common modifier (identifier 1-9) is looked up in
 * 2525E's common tables.
 */
export function describeSidc(sidc: NumericSidc | string): SidcDescription {
    const parsed = typeof sidc === 'string' ? parseSidc(sidc) : {ok: true as const, sidc, problems: []};
    if (!parsed.ok) return {problems: parsed.problems.map((p) => p.message)};
    if (parsed.sidc.kind !== 'numeric') return {problems: ['a 2525C letter code; convert it before describing it']};
    const s = parsed.sidc;
    const problems: string[] = [];
    const d = s.standard === '2525D' || s.standard === 'APP-6D';
    const entity = d ? (entityIndex2525D().get(entityKey(s.symbolSet, s.entityCode)) ?? getEntity(s.symbolSet, s.entityCode, s.standard)) : getEntity(s.symbolSet, s.entityCode, s.standard);
    if (!entity) problems.push(`entity ${s.entityCode} is not in symbol set ${s.symbolSet}${d ? ' of 2525D' : ''}`);
    const modifier = (sector: 1 | 2, code: string, identifier: string) => {
        if (code === '00' && identifier === '0') return undefined;
        const m = d && identifier === '0' ? modifierIndex2525D().get(modifierKey(s.symbolSet, sector, code)) : getSectorModifier(s.symbolSet, sector, code, identifier);
        if (!m) problems.push(`sector ${sector} modifier ${identifier === '0' ? '' : identifier}${code} is not defined for symbol set ${s.symbolSet}${d && identifier === '0' ? ' of 2525D' : ''}`);
        return m;
    };
    const sector1 = modifier(1, s.sector1, s.sector1Identifier);
    const sector2 = modifier(2, s.sector2, s.sector2Identifier);
    return {...(entity ? {entity} : {}), ...(sector1 ? {sector1} : {}), ...(sector2 ? {sector2} : {}), problems};
}
