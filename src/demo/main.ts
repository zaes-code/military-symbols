/**
 * The sample page: build a 2525E, 2525D or 2525C code from its parts (or type any), see it drawn, place
 * it on an OpenLayers or MapLibre map, select it to edit its amplifiers, and save or open the map as
 * GeoJSON. Not published.
 */
import './demo.css';
import {
    AMPLIFYING_DESCRIPTORS,
    CONTEXTS,
    HQ_TF_DUMMY,
    LETTER_IDENTITIES,
    LETTER_STATUSES,
    STANDARD_IDENTITIES,
    STATUSES,
    SYMBOL_SETS,
    formatNumericSidc,
    parseSidc,
    type NumericSidcFields,
} from '@zaes/sidc';
import {getEntity, listEntities, listSectorModifiers} from '@zaes/sidc/catalog';
import {C_TO_D, convert2525C} from '@zaes/sidc/2525c';
import {amplifierFields, onExtensionsChange, registeredEntities, renderSymbol, renderSymbolGroup, svgElement, validateAmplifier, type AmplifierField, type Amplifiers, type ColorMode, type LetterStandard} from '@zaes/military-symbols';
import {ICONS_2525B, POINTS_2525B} from '@zaes/military-symbols/2525b';
import {APP6B_NAMES, useAPP6B} from '@zaes/military-symbols/app6b';
import {sampleFeatures, supportAreaFeatures} from './samples';
import {POINTS_2525C} from '@zaes/military-symbols/2525c';
import {MilitaryCollection, UNITS_AT_LOCATION, configureMilitarySymbols, getMilitaryConfig, isMilitarySidc, militaryDisplayName, type MilitaryProperties, type PointSize} from '@zaes/military-symbols/map';
import {MilitarySymbolsHistory, MilitarySymbolsInteraction, attachMilitaryEditor, type MilitaryEditorOptions} from '@zaes/military-symbols/editor';
import {OWN_ENGINES, createEngine, type EngineHandle, type EngineName, type ViewState} from './engines';
import {demoEngines} from '@demo/extras';
import {HOUSE_COLORS, HOUSE_ICONS, iconSizeOf, iconSizes, restoreIconSizes, setCustom, setIconSize, type IconSize} from './custom';
import {customSampleFeatures} from './customSamples';
import {startSimulation, type Simulation} from './simulation';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
// The label is the option's tooltip too: the entity list cuts long paths off at its width.
const option = (value: string, label: string, selected = false) => `<option value="${value}" title="${escapeHtml(label)}"${selected ? ' selected' : ''}>${escapeHtml(label)}</option>`;
const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/** Symbol sets this library draws (the METOC sets are another library's). */
const DRAWN_SETS = SYMBOL_SETS.filter((s) => !['45', '46', '47'].includes(s.value));

type Standard = 'E' | 'D' | 'C' | 'B' | 'A';
/** 2525C and 2525B share their letter codes: the builder edits both the same way. */
const isLetter = (s: Standard) => s === 'C' || s === 'B' || s === 'A';
const letterStandardOf = (s: Standard) => (s === 'B' ? '2525B' : s === 'A' ? 'APP-6B' : '2525C') as LetterStandard;
const VERSION: Record<'E' | 'D', string> = {E: '15', D: '11'};
const STANDARD_NAME: Record<Standard, string> = {E: 'MIL-STD-2525E', D: 'MIL-STD-2525D', C: 'MIL-STD-2525C', B: 'MIL-STD-2525B', A: 'APP-6(B)'};

// ── 2525C's code tables (Appendix A, Tables A-I and A-II) ───────────────────────────────────────────

/** Coding scheme and battle dimension (or category), positions 1 and 3. */
const C_GROUPS: Record<string, string> = {
    SP: 'Warfighting · Space', SA: 'Warfighting · Air', SG: 'Warfighting · Ground', SS: 'Warfighting · Sea surface',
    SU: 'Warfighting · Subsurface', SF: 'Warfighting · Special operations forces',
    IP: 'Signals intelligence · Space', IA: 'Signals intelligence · Air', IG: 'Signals intelligence · Ground',
    IS: 'Signals intelligence · Sea surface', IU: 'Signals intelligence · Subsurface',
    OV: 'Stability operations · Violent activities', OL: 'Stability operations · Locations', OO: 'Stability operations · Operations',
    OI: 'Stability operations · Items', OP: 'Stability operations · Individual', OG: 'Stability operations · Nonmilitary group',
    OR: 'Stability operations · Rape',
    EI: 'Emergency management · Incidents', EN: 'Emergency management · Natural events', EO: 'Emergency management · Operations',
    EF: 'Emergency management · Infrastructure',
    GG: 'Tactical graphics · Command and control, maneuver', GM: 'Tactical graphics · Mobility and survivability',
    GF: 'Tactical graphics · Fire support', GS: 'Tactical graphics · Combat service support', GO: 'Tactical graphics · Other',
    GT: 'Tactical graphics · Tasks',
};
/** Position 11: headquarters, task force, feint/dummy. */
const C_HQ: [string, string][] = [['-', 'None'], ['A', 'Headquarters'], ['B', 'Task force headquarters'], ['C', 'Feint/dummy headquarters'], ['D', 'Feint/dummy task force headquarters'], ['E', 'Task force'], ['F', 'Feint/dummy'], ['G', 'Feint/dummy task force']];
/** Position 12 (echelon), or 11-12 (mobility, towed array). */
const C_ECHELON: [string, string][] = [
    ['-', 'None'], ['A', 'Team/crew'], ['B', 'Squad'], ['C', 'Section'], ['D', 'Platoon/detachment'], ['E', 'Company/battery/troop'],
    ['F', 'Battalion/squadron'], ['G', 'Regiment/group'], ['H', 'Brigade'], ['I', 'Division'], ['J', 'Corps/MEF'], ['K', 'Army'],
    ['L', 'Army group/front'], ['M', 'Region'], ['N', 'Command'],
    ['MO', 'Wheeled, limited cross country'], ['MP', 'Wheeled, cross country'], ['MQ', 'Tracked'], ['MR', 'Wheeled and tracked'],
    ['MS', 'Towed'], ['MT', 'Rail'], ['MU', 'Over snow'], ['MV', 'Sled'], ['MW', 'Pack animals'], ['MX', 'Barge'], ['MY', 'Amphibious'],
    ['NS', 'Towed array, short'], ['NL', 'Towed array, long'],
];

/** Every 2525C symbol this library draws, keyed by scheme, dimension and function ID, with its name. */
const C_ENTITIES: {key: string; name: string}[] = Object.entries(C_TO_D)
    .filter(([key, row]) => !key.startsWith('=') && C_GROUPS[key.slice(0, 2)] && !['45', '46'].includes(row[1]) && (key[0] !== 'G' || POINTS_2525C[key]))
    .map(([key, row]) => ({key, name: row[2] === '000000' ? 'Frame only' : getEntity(row[1], row[2])?.path.join(' › ') ?? `${row[1]} ${row[2]}`}));

/** 2525D/E identity (context, identity) to the 2525C letter; status likewise. */
const TO_LETTER_IDENTITY: Record<string, string> = {'00': 'P', '01': 'U', '02': 'A', '03': 'F', '04': 'N', '05': 'S', '06': 'H', '10': 'G', '11': 'W', '12': 'M', '13': 'D', '14': 'L', '15': 'J', '16': 'K'};
const TO_LETTER_STATUS: Record<string, string> = {'0': 'P', '1': 'A', '2': 'C', '3': 'D', '4': 'X', '5': 'F'};

// ── state ───────────────────────────────────────────────────────────────────────────────────────

const collection = new MilitaryCollection();
const history = new MilitarySymbolsHistory(collection);
let engine: EngineHandle | undefined;
let detach: (() => void) | undefined;
let editor: MilitarySymbolsInteraction | undefined;
let standard: Standard = 'E';
let fields: NumericSidcFields = {version: '15', context: '0', standardIdentity: '3', symbolSet: '10', status: '0', hqTfDummy: '0', amplifyingDescriptor: '00', entityCode: '121100', sector1: '00', sector2: '00'};
/** The 2525C code being built: its 15 letters are the state, the controls edit positions of it. */
let letter = 'SFGPUCI--------';

// ── the symbol builder ──────────────────────────────────────────────────────────────────────────

function fillSelect(id: string, html: string): void {
    const select = $<HTMLSelectElement>(id);
    select.innerHTML = html;
    // A list box keeps its choice in view.
    const chosen = select.size > 1 ? select.options[select.selectedIndex] : undefined;
    if (chosen) select.scrollTop = chosen.offsetTop - select.clientHeight / 2;
}

function populateBuilder(): void {
    for (const b of document.querySelectorAll<HTMLButtonElement>('#standard button')) b.setAttribute('aria-checked', String(b.dataset.standard === standard));
    $('numeric-fields').hidden = isLetter(standard);
    $('sector-fields').hidden = isLetter(standard);
    $('letter-fields').hidden = !isLetter(standard);
    if (isLetter(standard)) return populateLetter();
    fillSelect('context', CONTEXTS.map((c) => option(c.value, c.name, c.value === fields.context)).join(''));
    fillSelect('identity', STANDARD_IDENTITIES.map((c) => option(c.value, c.name, c.value === fields.standardIdentity)).join(''));
    fillSelect('set', DRAWN_SETS.map((c) => option(c.value, `${c.value} ${c.name}`, c.value === fields.symbolSet)).join(''));
    fillSelect('status', STATUSES.map((c) => option(c.value, c.name, c.value === fields.status)).join(''));
    fillSelect('hq', HQ_TF_DUMMY.map((c) => option(c.value, c.name, c.value === fields.hqTfDummy)).join(''));
    fillSelect('amp', AMPLIFYING_DESCRIPTORS.map((c) => option(c.value, c.value === '00' ? 'None' : `${c.name} (${c.kind})`, c.value === fields.amplifyingDescriptor)).join(''));
    populateEntities();
}

function populateEntities(): void {
    const query = $<HTMLInputElement>('search').value.trim().toLowerCase();
    if (isLetter(standard)) {
        const group = letter[0] + letter[2];
        const key = group + letter.slice(4, 10);
        const list = C_ENTITIES.filter((e) => e.key.startsWith(group) && (!query || e.name.toLowerCase().includes(query) || e.key.toLowerCase().includes(query)));
        fillSelect('entity', list.map((e) => option(e.key, `${e.key.slice(2).replace(/-+$/, '') || '—'}  ${e.name}`, e.key === key)).join(''));
        return showBuilt();
    }
    const set = fields.symbolSet ?? '10';
    const entities = withRegistered(set).filter((e) => (e.kind === 'icon' || e.kind === 'point' || e.kind === 'frame') && (!query || e.path.join(' ').toLowerCase().includes(query) || e.code.includes(query)));
    if (!entities.some((e) => e.code === fields.entityCode)) fields = {...fields, entityCode: entities[0]?.code ?? '000000'};
    fillSelect('entity', entities.map((e) => option(e.code, `${e.code}  ${e.path.join(' › ')}`, e.code === fields.entityCode)).join(''));
    const modifiers = (sector: 1 | 2) =>
        option('0:00', 'None') +
        listSectorModifiers(set, sector).filter((m) => m.code !== '00').map((m) => option(`0:${m.code}`, `${m.code} ${m.name}`)).join('') +
        listSectorModifiers('common', sector).map((m) => option(`${m.code[0]}:${m.code.slice(1)}`, `common ${m.code} ${m.name}`)).join('');
    fillSelect('sector1', modifiers(1));
    fillSelect('sector2', modifiers(2));
    $<HTMLSelectElement>('sector1').value = `${fields.sector1Identifier ?? '0'}:${fields.sector1 ?? '00'}`;
    $<HTMLSelectElement>('sector2').value = `${fields.sector2Identifier ?? '0'}:${fields.sector2 ?? '00'}`;
    showBuilt();
}

/** A set's catalog entities, and the host's registered ones (custom symbols), in code order. */
function withRegistered(set: string): ReturnType<typeof listEntities> {
    const own = registeredEntities().filter((e) => e.symbolSet === set);
    const list = listEntities({symbolSet: set}).map((e) => own.find((o) => o.code === e.code) ?? e);
    for (const e of own) if (!list.some((l) => l.code === e.code)) list.push(e);
    return list.sort((a, b) => a.code.localeCompare(b.code));
}

/** The 2525C controls, set from the letters. */
function populateLetter(): void {
    const graphic = letter[0] === 'G';
    const installation = letter[10] === 'H';
    const mobility = /^[MN]/.test(letter[10]);
    fillSelect('c-identity', LETTER_IDENTITIES.map((c) => option(c.value, c.name, c.value === letter[1])).join(''));
    fillSelect('c-status', LETTER_STATUSES.map((c) => option(c.value, c.name, c.value === letter[3])).join(''));
    fillSelect('c-group', Object.entries(C_GROUPS).map(([k, name]) => option(k, name, k === letter[0] + letter[2])).join(''));
    fillSelect('c-hq', installation ? option('H-', 'Installation', letter[11] !== 'B') + option('HB', 'Feint/dummy installation', letter[11] === 'B') : C_HQ.map(([v, n]) => option(v, n, !mobility && v === letter[10])).join(''));
    fillSelect('c-echelon', C_ECHELON.map(([v, n]) => option(v, n, mobility ? v === letter.slice(10, 12) : v === letter[11])).join(''));
    $<HTMLSelectElement>('c-hq').disabled = graphic || mobility;
    $<HTMLSelectElement>('c-echelon').disabled = graphic || installation;
    populateEntities();
}

/** The 2525C letters, from the controls. */
function readLetter(): void {
    const group = $<HTMLSelectElement>('c-group').value;
    const chosen = $<HTMLSelectElement>('entity').value;
    const key = chosen.startsWith(group) ? chosen : (C_ENTITIES.find((e) => e.key.startsWith(group))?.key ?? `${group}------`);
    const fn = key.slice(2);
    const graphic = group[0] === 'G';
    const installation = group === 'SG' && fn[0] === 'I';
    const hq = $<HTMLSelectElement>('c-hq').value;
    const echelon = $<HTMLSelectElement>('c-echelon').value;
    let modifier = '--';
    if (installation) modifier = hq === 'HB' ? 'HB' : 'H-';
    else if (!graphic) modifier = echelon.length === 2 ? echelon : (hq.length === 1 ? hq : '-') + (echelon.length === 1 ? echelon : '-');
    const country = graphic ? '--' : letter.slice(12, 14);
    letter = group[0] + $<HTMLSelectElement>('c-identity').value + group[1] + $<HTMLSelectElement>('c-status').value + fn + modifier + country + (graphic ? 'X' : '-');
    populateLetter();
}

function builtSidc(): string {
    if (isLetter(standard)) return letter;
    const code = formatNumericSidc({...fields, version: VERSION[standard]});
    // A 2525D code is 20 digits unless it names a country (positions 21-30).
    return standard === 'D' && /^0+$/.test(code.slice(20)) ? code.slice(0, 20) : code;
}

function showBuilt(): void {
    const sidc = builtSidc();
    $<HTMLInputElement>('sidc').value = sidc;
    const r = renderSymbol(sidc, {...getMilitaryConfig().display, letterStandard: letterStandardOf(standard), size: 70});
    $('preview').innerHTML = r.svg;
    const cName = C_ENTITIES.find((e) => e.key === letter[0] + letter[2] + letter.slice(4, 10))?.name;
    $('preview-name').textContent = isLetter(standard) ? (cName ?? sidc) : militaryDisplayName(sidc);
    $('preview-standard').textContent = STANDARD_NAME[standard];
    // A custom icon's note (its code is not the standard's) is information, not a fault: shown softer.
    $('preview-problems').innerHTML = r.problems.map((p) => `<span${p.includes('drawn with the registered') ? ' class="note"' : ''}>${escapeHtml(p)}</span>`).join('; ');
    $<HTMLButtonElement>('place').disabled = !isMilitarySidc(sidc);
    // The house icons follow the builder's identity.
    showCustomIcons();
    showCodeSize();
    showGroup(sidc);
}

/** The Examples tab's units at one location: the builder's symbol over two others of its identity. */
function showGroup(sidc: string): void {
    const identity = isLetter(standard) ? '3' : (fields.standardIdentity ?? '3');
    const others = ['121100', '120500'].map((entity) => formatNumericSidc({version: '15', standardIdentity: identity, symbolSet: '10', entityCode: entity, amplifyingDescriptor: '15'}));
    const display = {...getMilitaryConfig().display, size: 34, letterStandard: letterStandardOf(standard)};
    const group = renderSymbolGroup([sidc, ...others], display);
    const preview = $('group-preview');
    // As an element, the way a page places a picture it builds (svgElement).
    preview.replaceChildren(...(group.width ? [svgElement(group.svg)] : []));
}

function readBuilder(): void {
    if (isLetter(standard)) return readLetter();
    const [s1i, s1] = $<HTMLSelectElement>('sector1').value.split(':');
    const [s2i, s2] = $<HTMLSelectElement>('sector2').value.split(':');
    fields = {
        ...fields,
        context: $<HTMLSelectElement>('context').value,
        standardIdentity: $<HTMLSelectElement>('identity').value,
        status: $<HTMLSelectElement>('status').value,
        hqTfDummy: $<HTMLSelectElement>('hq').value,
        amplifyingDescriptor: $<HTMLSelectElement>('amp').value,
        entityCode: $<HTMLSelectElement>('entity').value,
        sector1: s1,
        sector1Identifier: s1i,
        sector2: s2,
        sector2Identifier: s2i,
    };
    showBuilt();
}

/** The builder's fields from a 2525D/E code. */
function fieldsOf(code: string): NumericSidcFields | undefined {
    const parsed = parseSidc(code);
    if (!parsed.ok || parsed.sidc.kind !== 'numeric') return undefined;
    const s = parsed.sidc;
    return {
        version: s.version, context: s.context, standardIdentity: s.standardIdentity, symbolSet: s.symbolSet, status: s.status,
        hqTfDummy: s.hqTfDummy, amplifyingDescriptor: s.amplifyingDescriptor, entityCode: s.entityCode, sector1: s.sector1, sector2: s.sector2,
        sector1Identifier: s.sector1Identifier, sector2Identifier: s.sector2Identifier, frameShape: s.frameShape, country: s.country,
    };
}

/** Switches the builder's standard, carrying the symbol across where the versions share it. */
function setStandard(next: Standard): void {
    if (next === standard) return;
    if (isLetter(next) && isLetter(standard)) {
        // 2525C and 2525B: the same letters, read as the other standard.
    } else if (isLetter(next)) {
        // The 2525C symbol the crosswalk turns into this one, if there is one.
        const key = C_ENTITIES.find((e) => C_TO_D[e.key][1] === fields.symbolSet && C_TO_D[e.key][2] === fields.entityCode)?.key;
        if (key) {
            const identity = TO_LETTER_IDENTITY[(fields.context === '1' ? '1' : '0') + fields.standardIdentity] ?? 'F';
            letter = key[0] + identity + key[1] + (TO_LETTER_STATUS[fields.status ?? '0'] ?? 'P') + key.slice(2) + (key[0] === 'G' ? '----X' : '-----');
        }
    } else if (isLetter(standard)) {
        const converted = convert2525C(letter);
        const f = converted.ok ? fieldsOf(converted.sidc) : undefined;
        if (f) fields = f;
    }
    standard = next;
    $<HTMLInputElement>('search').value = '';
    applyDisplay();
    populateBuilder();
}

/** A code typed or pasted into the code box sets the standard and every control. */
function readTypedSidc(): void {
    const typed = $<HTMLInputElement>('sidc').value.trim().toUpperCase();
    const parsed = parseSidc(typed);
    if (!parsed.ok) {
        $('preview-problems').textContent = parsed.problems.map((p) => p.message).join('; ');
        return;
    }
    if (parsed.sidc.kind === 'letter') {
        if (!isLetter(standard)) standard = 'C';
        letter = typed;
    } else {
        standard = parsed.sidc.standard === '2525D' || parsed.sidc.standard === 'APP-6D' ? 'D' : 'E';
        fields = fieldsOf(typed) ?? fields;
    }
    $<HTMLInputElement>('search').value = '';
    populateBuilder();
}

// ── the selected symbol ─────────────────────────────────────────────────────────────────────────

/** A small drawing of a code, for the selection bar and the dialog. */
function thumbnail(name: string): string {
    return renderSymbol(name, {...getMilitaryConfig().display, size: 40}).svg;
}

/** The selection bar over the map: what is selected, with Edit and Delete. */
function showSelection(): void {
    const id = editor?.selectedId ?? null;
    const selected = id ? collection.get(id) : undefined;
    // A bracket of units at one location is moved, not edited: no bar (each unit in it has its own).
    const feature = selected?.properties.military.name === UNITS_AT_LOCATION ? undefined : selected;
    $('selection').hidden = !feature;
    if (!feature) {
        const dialog = $<HTMLDialogElement>('edit-dialog');
        if (dialog.open && !picking) dialog.close();
        return;
    }
    // The edit panel follows the selection to another symbol (not while a pairing line is being picked).
    if ($<HTMLDialogElement>('edit-dialog').open && !picking && id !== editingId) openEditor();
    const name = feature.properties.military.name;
    $('selection-preview').innerHTML = thumbnail(name);
    $('selection-name').textContent = militaryDisplayName(name);
    $('selection-code').textContent = name;
}

/** Opens the edit dialog on the selected symbol. */
function openEditor(): void {
    const id = editor?.selectedId ?? null;
    const feature = id ? collection.get(id) : undefined;
    if (!feature || feature.properties.military.name === UNITS_AT_LOCATION) return;
    const props = feature.properties.military;
    $('selected-preview').innerHTML = thumbnail(props.name);
    $('selected-name').textContent = militaryDisplayName(props.name);
    $<HTMLInputElement>('selected-sidc').value = props.name;
    $<HTMLSelectElement>('selected-size').value = props.size ?? 'medium';
    fillAmplifierFields(props);
    $<HTMLInputElement>('selected-direction').value = props.direction === undefined ? '' : String(Math.round(props.direction));
    fillLeader(props);
    fillPaired(feature.id === undefined ? '' : String(feature.id), props);
    editingId = id;
    const dialog = $<HTMLDialogElement>('edit-dialog');
    // Beside the map, not over it: the map stays live while the symbol is edited.
    if (!dialog.open) dialog.show();
}

/** The symbol the edit panel shows. */
let editingId: string | null = null;

/**
 * The pairing line (AK) row: every other symbol on the map, by name and designation, linked by id so the
 * line stays on it as either moves. A line drawn to a fixed position (set in code or a file) is offered
 * as that, so the dialog does not lose it. Only symbols that take a pairing line show the row.
 */
function fillPaired(id: string, props: MilitaryProperties): void {
    const options = props.letterStandard ? {letterStandard: props.letterStandard} : {};
    const takes = amplifierFields(props.name, options).some((f) => f.field === 'AK');
    $('paired-row').hidden = !takes;
    if (!takes) return;
    const ak = props.amplifiers?.AK;
    const label = (f: ReturnType<typeof collection.list>[number]) => {
        const p = f.properties.military;
        const t = typeof p.amplifiers?.T === 'string' ? `${p.amplifiers.T} · ` : '';
        return `${t}${militaryDisplayName(p.name).split(' › ').slice(-1)[0]}`;
    };
    const others = collection.list().filter((f) => String(f.id) !== id && f.properties.military.name !== UNITS_AT_LOCATION);
    $<HTMLSelectElement>('selected-paired').innerHTML =
        option('', 'None') +
        (ak && !ak.target ? option('fixed', `A fixed position (${ak.to[1].toFixed(3)}, ${ak.to[0].toFixed(3)})`, true) : '') +
        others.map((f) => option(String(f.id), label(f), ak?.target === String(f.id))).join('');
    $<HTMLInputElement>('selected-paired-dotted').checked = !!ak?.dotted;
}

/** The speed leader (AJ) row, where the symbol takes one: its direction and its length in pixels. */
function fillLeader(props: MilitaryProperties): void {
    const options = props.letterStandard ? {letterStandard: props.letterStandard} : {};
    const takes = amplifierFields(props.name, options).some((f) => f.field === 'AJ');
    $('leader-row').hidden = !takes;
    const aj = props.amplifiers?.AJ;
    $<HTMLInputElement>('selected-leader-direction').value = aj ? String(Math.round(aj.direction)) : '';
    $<HTMLInputElement>('selected-leader-length').value = aj ? String(Math.round(aj.length)) : '';
}

/**
 * The speed leader the row describes: none without a length; with no direction given it points along
 * the direction of movement, which is where a track heads.
 */
function leaderFromRow(current: MilitaryProperties['amplifiers'], movement: string): Amplifiers['AJ'] | undefined {
    if ($('leader-row').hidden) return current?.AJ;
    const length = Number($<HTMLInputElement>('selected-leader-length').value);
    const typed = $<HTMLInputElement>('selected-leader-direction').value.trim();
    const direction = typed !== '' ? Number(typed) : movement !== '' ? Number(movement) : NaN;
    if (!(length > 0) || !Number.isFinite(direction)) return undefined;
    return {direction: ((direction % 360) + 360) % 360, length};
}

/** The symbol whose pairing line is being picked on the map, while the dialog waits hidden. */
let picking: string | undefined;
const PICK_HINT = 'Click the symbol to pair with. Esc cancels.';

/** Hides the dialog, keeping what was typed in it, until a symbol is clicked or Esc. */
function startPick(): void {
    const id = editor?.selectedId;
    if (!id) return;
    picking = id;
    $<HTMLDialogElement>('edit-dialog').close();
    $('mode').textContent = PICK_HINT;
}

/** Back to the dialog with the picked symbol in the Paired with list (applied with Apply, as any edit). */
function endPick(picked?: string): void {
    const source = picking;
    picking = undefined;
    $('mode').textContent = '';
    if (!source) return;
    if (picked && picked !== source) {
        const select = $<HTMLSelectElement>('selected-paired');
        const feature = collection.get(picked);
        if (feature && ![...select.options].some((o) => o.value === picked)) select.insertAdjacentHTML('beforeend', option(picked, militaryDisplayName(feature.properties.military.name)));
        select.value = picked;
    }
    editor?.select(source);
    showSelection();
    const dialog = $<HTMLDialogElement>('edit-dialog');
    if (!dialog.open) dialog.show();
}

/** The pairing line the row describes: linked to a symbol, kept as a fixed position, or none. */
function pairedFromRow(current: MilitaryProperties['amplifiers']): Amplifiers['AK'] | undefined {
    if ($('paired-row').hidden) return current?.AK;
    const value = $<HTMLSelectElement>('selected-paired').value;
    const dotted = $<HTMLInputElement>('selected-paired-dotted').checked;
    const style = {...(dotted ? {dotted: true} : {}), color: current?.AK?.color ?? '#0072CE'};
    if (value === 'fixed' && current?.AK) return {to: current.AK.to, ...style};
    const other = value ? collection.get(value) : undefined;
    if (!other || other.geometry.type !== 'Point') return undefined;
    const [lon, lat] = other.geometry.coordinates;
    return {to: [lon, lat], target: value, ...style};
}

/** A list longer than this is offered as suggestions on a text box (the GENC countries), not a select. */
const SELECT_LIMIT = 40;

/**
 * The amplifier inputs for a symbol: only the fields it places (`amplifierFields`), each with Table VI's
 * title, length and list of values; a value it holds for a field it has no place for is shown too, marked,
 * so it can be cleared. Each value is checked as it is typed, and the symbol's own problems are listed.
 */
function fillAmplifierFields(props: MilitaryProperties): void {
    const options = props.letterStandard ? {letterStandard: props.letterStandard} : {};
    const offered = amplifierFields(props.name, options);
    const text = offered.filter((f) => f.kind === 'text');
    const given = (props.amplifiers ?? {}) as Record<string, unknown>;
    const stray = Object.keys(given).filter((k) => typeof given[k] === 'string' && !text.some((f) => f.field === k));
    const input = (f: AmplifierField, value: string): string => {
        const attrs = `data-field="${f.field}" aria-label="${escapeHtml(`${f.field} ${f.title ?? ''}`.trim())}"${f.maxLength ? ` maxlength="${f.maxLength}"` : ''}`;
        if (f.values && f.values.length <= SELECT_LIMIT) {
            const known = f.values.some((v) => v.value === value);
            const opts = [`<option value="">${escapeHtml(f.title ?? '')}</option>`];
            if (value && !known) opts.push(`<option selected>${escapeHtml(value)}</option>`);
            for (const v of f.values) opts.push(`<option value="${escapeHtml(v.value)}"${v.value === value ? ' selected' : ''}>${escapeHtml(v.value === v.label || v.label.startsWith(`${v.value} `) ? v.label : `${v.value}: ${v.label}`)}</option>`);
            return `<select ${attrs}>${opts.join('')}</select>`;
        }
        const list = f.values ? ` list="values-${f.field}"` : '';
        const datalist = f.values ? `<datalist id="values-${f.field}">${f.values.map((v) => `<option value="${escapeHtml(v.value)}">${escapeHtml(v.label)}</option>`).join('')}</datalist>` : '';
        return `<input ${attrs}${list} placeholder="${escapeHtml(f.title ?? f.format ?? '')}" value="${escapeHtml(value)}" spellcheck="false" autocomplete="off">${datalist}`;
    };
    // What each letter means, on the whole row (the letter too): Table VI's title, its length and its format.
    const tip = (f: AmplifierField) => [`${f.field}: ${f.title ?? 'not drawn on this symbol'}`, f.maxLength ? `up to ${f.maxLength} characters` : '', f.format ?? ''].filter(Boolean).map(escapeHtml).join('&#10;');
    const row = (f: AmplifierField, value: string, note = '') =>
        `<label${note ? ' class="stray"' : ''} title="${tip(f)}"><span>${f.field}</span>${input(f, value)}<small class="field-error">${escapeHtml(note)}</small></label>`;
    $('amplifier-fields').innerHTML =
        (text.length ? '' : '<p class="hint">This symbol takes no text amplifiers.</p>') +
        text.map((f) => row(f, String(given[f.field] ?? ''))).join('') +
        stray.map((k) => row({field: k, kind: 'text'}, String(given[k]), 'not drawn on this symbol')).join('');
    // Direction of movement only where the symbol draws it.
    $<HTMLInputElement>('selected-direction').closest('label')!.hidden = !offered.some((f) => f.field === 'Q');
    for (const el of document.querySelectorAll<HTMLInputElement | HTMLSelectElement>('#amplifier-fields [data-field]')) {
        el.addEventListener('input', () => checkAmplifier(el));
        checkAmplifier(el);
    }
    showSymbolProblems(props);
}

/** Checks one input against Table VI as it is typed. */
function checkAmplifier(el: HTMLInputElement | HTMLSelectElement): void {
    const label = el.closest('label')!;
    if (label.classList.contains('stray')) return;
    const value = el.value.trim();
    const message = value ? validateAmplifier(el.dataset.field!, value) : undefined;
    label.querySelector<HTMLElement>('.field-error')!.textContent = message ?? '';
    label.classList.toggle('invalid', !!message);
}

/** What the library says about the symbol as it stands: fields it cannot place, values it cuts or doubts. */
function showSymbolProblems(props: MilitaryProperties): void {
    const amplifiers: Record<string, unknown> = {...(props.amplifiers ?? {})};
    if (props.direction !== undefined) amplifiers.Q = props.direction;
    const r = renderSymbol(props.name, {
        ...getMilitaryConfig().display,
        ...(props.letterStandard ? {letterStandard: props.letterStandard} : {}),
        amplifiers: amplifiers as Amplifiers,
    });
    const box = $('symbol-problems');
    box.hidden = !r.problems.length;
    box.innerHTML = r.problems.map((p) => `<li>${escapeHtml(p)}</li>`).join('');
}

function applySelection(): void {
    const id = editor?.selectedId;
    if (!id) return;
    // The text fields from the dialog; the graphic ones it does not edit (speed leader, area of uncertainty,
    // trailer) kept as they were, and the pairing line from its row.
    const current = collection.get(id)?.properties.military.amplifiers;
    const amplifiers: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(current ?? {})) if (typeof v !== 'string' && k !== 'AK' && k !== 'AJ') amplifiers[k] = v;
    for (const input of document.querySelectorAll<HTMLInputElement | HTMLSelectElement>('#amplifier-fields [data-field]')) if (input.value.trim()) amplifiers[input.dataset.field!] = input.value.trim();
    const ak = pairedFromRow(current);
    if (ak) amplifiers.AK = ak;
    const aj = leaderFromRow(current, $<HTMLInputElement>('selected-direction').value.trim());
    if (aj) amplifiers.AJ = aj;
    const size = $<HTMLSelectElement>('selected-size').value as PointSize;
    const direction = $<HTMLInputElement>('selected-direction').value.trim();
    const patch: Partial<Omit<MilitaryProperties, 'name'>> = {
        amplifiers: Object.keys(amplifiers).length ? (amplifiers as Amplifiers) : undefined,
        size: size === 'medium' ? undefined : size,
        direction: direction === '' ? undefined : Number(direction),
    };
    collection.setProperties(id, patch);
    history.checkpoint();
    // A changed code replaces the symbol in place.
    const sidc = $<HTMLInputElement>('selected-sidc').value.trim();
    const feature = collection.get(id);
    if (feature && sidc !== feature.properties.military.name && isMilitarySidc(sidc)) {
        const replacement = {...feature, properties: {military: {...feature.properties.military, name: sidc}}};
        const newId = collection.replace(id, replacement);
        editor?.select(newId);
    }
    showSelection();
    // The dialog stays open (its close button, Cancel and Esc close it), showing what was applied.
    openEditor();
}

// ── the gallery: every symbol of a standard ─────────────────────────────────────────────────────────

let galleryStandard: Standard = 'E';
let galleryRun = 0;

/** Every symbol the library draws for a standard, as [code, name] in the chosen identity. */
function galleryEntries(std: Standard, identity: string): [string, string][] {
    if (isLetter(std)) {
        const letter = TO_LETTER_IDENTITY['0' + identity] ?? 'F';
        const code = (key: string) => key[0] + letter + key[1] + 'P' + key.slice(2) + (key[0] === 'G' ? '----X' : '-----');
        const list: [string, string][] = C_ENTITIES.map((e) => [code(e.key), e.name]);
        if (std === 'C') return list;
        // APP-6(B): its own codes and names (its graphics coded G*T* and G*C*).
        if (std === 'A') return Object.entries(APP6B_NAMES).map(([k, name]): [string, string] => [code(k), `${k[0]}*${k[1]}*${k.slice(2)} ${name}`]);
        // 2525B: the codes it shares with 2525C (the rest draw as 2525C, with a problem) and its own.
        const own = [...Object.keys(ICONS_2525B), ...Object.keys(POINTS_2525B)].filter((k) => !C_ENTITIES.some((e) => e.key === k));
        return [...list, ...own.map((k): [string, string] => [code(k), `2525B ${k}`])];
    }
    const out: [string, string][] = [];
    for (const set of DRAWN_SETS) {
        for (const e of withRegistered(set.value)) {
            if (e.kind !== 'icon' && e.kind !== 'point' && e.kind !== 'frame') continue;
            const code = formatNumericSidc({version: VERSION[std], standardIdentity: identity, symbolSet: set.value, entityCode: e.code});
            out.push([std === 'D' ? code.slice(0, 20) : code, `${set.value} ${e.code} ${e.path.join(' › ')}`]);
        }
    }
    return out;
}

/** Draws the gallery in chunks, so the page answers while a thousand symbols are drawn. */
function showGallery(): void {
    const run = ++galleryRun;
    for (const b of document.querySelectorAll<HTMLButtonElement>('#gallery-standard button')) b.setAttribute('aria-checked', String(b.dataset.standard === galleryStandard));
    const query = $<HTMLInputElement>('gallery-search').value.trim().toLowerCase();
    const all = galleryEntries(galleryStandard, $<HTMLSelectElement>('gallery-identity').value);
    const list = all.filter(([code, name]) => !query || name.toLowerCase().includes(query) || code.toLowerCase().includes(query));
    const grid = $('gallery-grid');
    grid.innerHTML = '';
    let drawn = 0;
    let missing = 0;
    const display = {...getMilitaryConfig().display, letterStandard: letterStandardOf(galleryStandard), size: 44};
    const step = () => {
        if (run !== galleryRun) return;
        const html: string[] = [];
        for (const [code, name] of list.slice(drawn, drawn + 120)) {
            const r = renderSymbol(code, display);
            // A symbol this standard does not define (2525D lacks a few 2525E points) is left out.
            if (!r.svg || r.width === 0 || r.invalid || r.problems.some((p) => p.startsWith('no drawing') || p.includes('is not a 2525B symbol') || p.includes('is not an APP-6(B)'))) {
                missing++;
                continue;
            }
            html.push(`<button type="button" class="gallery-cell" data-code="${code}" title="${escapeHtml(name)}"><span class="art">${r.svg}</span><span class="code">${code}</span><span class="name">${escapeHtml(name)}</span></button>`);
        }
        grid.insertAdjacentHTML('beforeend', html.join(''));
        drawn += 120;
        $('gallery-count').textContent = `${Math.min(drawn, list.length) - missing} symbols${missing ? ` (${missing} ${galleryStandard === 'A' ? 'APP-6(B) codes it draws no symbol for' : `${galleryStandard === 'B' ? '2525C' : '2525E'} entities this standard does not define`})` : ''}${drawn < list.length ? '…' : ''}`;
        if (drawn < list.length) setTimeout(step, 0);
    };
    step();
}

function openGallery(): void {
    galleryStandard = standard;
    const dialog = $<HTMLDialogElement>('gallery');
    if (!dialog.open) dialog.showModal();
    showGallery();
}

// ── the map ─────────────────────────────────────────────────────────────────────────────────────

/** Counts engine picks: an extra engine loads on demand, and only the latest pick may take the map. */
let engineRequest = 0;
/** The view the latest engine was asked to open at, for a pick made while it still loads. */
let lastView: ViewState = {center: [-116.6, 35.28], zoom: 10};

async function startEngine(name: EngineName, state: ViewState): Promise<void> {
    const request = ++engineRequest;
    lastView = state;
    simLayer?.dispose();
    simLayer = undefined;
    detach?.();
    detach = undefined;
    engine?.dispose();
    engine = undefined;
    // Each engine in a box of its own: one still loading when a later pick arrives builds there, out
    // of the way of the engine that replaced it, and goes with its box.
    const map = $('map');
    map.innerHTML = '';
    const target = document.createElement('div');
    target.style.cssText = 'position: absolute; inset: 0';
    map.append(target);
    const leaders = $<HTMLInputElement>('leader-lines').checked;
    let next: EngineHandle;
    try {
        next = await createEngine(name, target, collection, state, leaders, demoEngines);
    } catch (e) {
        if (request === engineRequest) {
            $('mode').textContent = `Could not start the map engine: ${(e as Error).message}`;
            $<HTMLButtonElement>('sim-start').disabled = true;
        }
        target.remove();
        return;
    }
    // A later pick arrived while this engine loaded: it is not wanted.
    if (request !== engineRequest) {
        next.dispose();
        target.remove();
        return;
    }
    engine = next;
    // Leader lines switched while the engine loaded.
    const leadersNow = $<HTMLInputElement>('leader-lines').checked;
    if (leadersNow !== leaders) engine.setLeaderLines?.(leadersNow);
    $('zoom').classList.toggle('is-3d', !!engine.tilt);
    if (!editor) {
        editor = new MilitarySymbolsInteraction(collection, engine.view, handleOptions());
        editor.subscribe((e) => {
            if (e.type === 'drawend') editor?.select(e.id);
            if (e.type === 'commit' || e.type === 'drawend') history.checkpoint();
            // Picking the pairing line's other end: the next symbol selected is it.
            if (picking && editor?.selectedId && editor.selectedId !== picking) return endPick(editor.selectedId);
            showSelection();
            $('mode').textContent = picking ? PICK_HINT : editor?.drawing ? `Click the map to place ${militaryDisplayName(editor.drawing)}. Esc cancels.` : '';
        });
    } else editor.setView(engine.view);
    detach = attachMilitaryEditor(engine.host, editor);
    // A running simulation moves to the new map, or stops where the engine cannot draw it.
    if (simulation && engine.addCollection) simLayer = engine.addCollection(simulation.collection);
    else if (simulation) toggleSimulation();
    $<HTMLButtonElement>('sim-start').disabled = !engine.addCollection;
    if (!engine.addCollection) $('sim-stats').textContent = 'Not on this map engine: it draws thousands of moving units too slowly.';
    else if (!simulation) $('sim-stats').textContent = '';
}

// ── the simulation ──────────────────────────────────────────────────────────────────────────────

let simulation: Simulation | undefined;
let simLayer: {refresh(): void; dispose(): void} | undefined;

function toggleSimulation(): void {
    const button = $<HTMLButtonElement>('sim-start');
    if (simulation) {
        simLayer?.dispose();
        simulation.stop();
        simulation = undefined;
        simLayer = undefined;
        button.textContent = 'Start';
        $('sim-stats').textContent = '';
        return;
    }
    const count = Number($<HTMLInputElement>('sim-count').value);
    const hz = Number($<HTMLSelectElement>('sim-rate').value);
    simulation = startSimulation(count, hz, (s) => {
        $('sim-stats').textContent = `${s.units.toLocaleString()} units · ${s.fps} fps · update ${s.updateMs} ms`;
    });
    simLayer = engine?.addCollection?.(simulation.collection);
    button.textContent = 'Stop';
    $('sim-stats').textContent = `${count.toLocaleString()} units · starting…`;
}

function applyDisplay(): void {
    configureMilitarySymbols({
        symbolPx: Number($<HTMLInputElement>('size').value),
        amplifiers: $<HTMLInputElement>('show-amplifiers').checked,
        fullSizeScale: Number($<HTMLSelectElement>('full-size-scale').value),
        stackUnits: $<HTMLInputElement>('stack-units').checked,
        pairingToGroup: $<HTMLInputElement>('pairing-to-unit').checked ? 'unit' : 'location',
        display: {
            colorMode: $<HTMLSelectElement>('color-mode').value as ColorMode,
            frame: $<HTMLInputElement>('show-frame').checked,
            fill: $<HTMLInputElement>('show-fill').checked,
            icon: $<HTMLInputElement>('show-icon').checked,
            unfilled: $<HTMLInputElement>('unfilled').checked,
            condition: $<HTMLInputElement>('bars').checked ? 'bar' : 'slash',
            ...iconScaleOption($<HTMLSelectElement>('icon-scale').value),
            ...($<HTMLSelectElement>('hq-staff').value !== '1' ? {hqStaffLength: Number($<HTMLSelectElement>('hq-staff').value)} : {}),
            ...($<HTMLSelectElement>('text-scale').value !== '1' ? {textScale: Number($<HTMLSelectElement>('text-scale').value)} : {}),
            ...textOptions(),
            letterStandard: letterStandardOf(standard),
            ...($<HTMLInputElement>('custom-colors').checked ? HOUSE_COLORS : {}),
        },
    });
    engine?.refresh();
    simLayer?.refresh();
    // The handles too: a selected unit's bullseye moves when units stop or start stacking.
    editor?.setOptions({});
    showBuilt();
}

/** A color choice's value: its color when set to Custom, none for the standard. */
function chosenColor(id: string): string | undefined {
    const custom = $<HTMLSelectElement>(`${id}-mode`).value === 'custom';
    // The picker shows only for a color of one's own: Standard has none to pick.
    $<HTMLInputElement>(id).hidden = !custom;
    return custom ? $<HTMLInputElement>(id).value : undefined;
}

/** The amplifier text's colors and box, as display options: only what is set apart from the standard. */
function textOptions(): {textColor?: string; textHaloColor?: string; textBackdrop?: {color?: string; opacity: number; borderColor?: string}} {
    const color = chosenColor('text-color');
    const halo = chosenColor('halo-color');
    const box = chosenColor('box-color');
    const border = chosenColor('box-border');
    const opacity = Number($<HTMLInputElement>('box-opacity').value) / 100;
    $('box-opacity-value').textContent = `${Math.round(opacity * 100)}%`;
    return {
        ...(color ? {textColor: color} : {}),
        ...(halo ? {textHaloColor: halo} : {}),
        ...($<HTMLInputElement>('text-backdrop').checked ? {textBackdrop: {opacity, ...(box ? {color: box} : {}), ...(border ? {borderColor: border} : {})}} : {}),
    };
}

/** The Icon size select's value as a display option: none for the standard size. */
function iconScaleOption(value: string): {iconScale?: number | 'fit'} {
    if (value === 'fit') return {iconScale: 'fit'};
    const k = Number(value);
    return k > 1 ? {iconScale: k} : {};
}

// ── custom symbols: the extension API ───────────────────────────────────────────────────────────

/** Registers what the Custom symbols card has on; the map, builder and gallery follow the registrations. */
function applyCustom(): void {
    setCustom('icons', $<HTMLInputElement>('custom-icons-on').checked);
    setCustom('layout', $<HTMLInputElement>('custom-layout').checked);
    setCustom('readiness', $<HTMLInputElement>('custom-readiness').checked);
    showCustomIcons();
}

/** The house icons in the builder's identity, each a button that loads it into the builder. */
function showCustomIcons(): void {
    const on = $<HTMLInputElement>('custom-icons-on').checked;
    const grid = $('custom-icons');
    grid.hidden = !on;
    if (!on) return;
    const identity = isLetter(standard) ? '3' : (fields.standardIdentity ?? '3');
    const display = {...getMilitaryConfig().display, size: 44};
    grid.innerHTML = HOUSE_ICONS.map((icon) => {
        const code = formatNumericSidc({version: '15', standardIdentity: identity, symbolSet: icon.set, entityCode: icon.entity});
        return `<button type="button" class="gallery-cell" data-code="${escapeHtml(code)}" title="${escapeHtml(`${icon.name}
${code}`)}"><span class="art">${renderSymbol(code, display).svg}</span><span class="name">${escapeHtml(icon.name)}</span></button>`;
    }).join('');
}

// ── one code's icon size: style.iconScale ──────────────────────────────────────────────────────

/** Why the library refused the last size asked for, and for which code. */
let codeSizeNote = {key: '', text: ''};

/** The size select for the builder's code, and the list of codes sized so far. */
function showCodeSize(): void {
    const select = $<HTMLSelectElement>('code-size');
    const numeric = !isLetter(standard);
    select.disabled = !numeric;
    const size = numeric ? iconSizeOf(fields.symbolSet!, fields.entityCode!) : undefined;
    select.value = size === undefined ? '' : String(size);
    $('code-size-note').textContent = !numeric ? 'For 2525E and 2525D codes.' : codeSizeNote.key === fields.symbolSet! + fields.entityCode! ? codeSizeNote.text : '';
    $('code-sizes').innerHTML = iconSizes()
        .map(({set, entity, scale}) => {
            const name = militaryDisplayName(formatNumericSidc({version: '15', standardIdentity: '3', symbolSet: set, entityCode: entity}));
            return `<li><span class="name" title="${escapeHtml(`${set} ${entity} ${name}`)}">${escapeHtml(name)}</span><span>${scale === 'fit' ? 'largest' : `${scale}x`}</span><button type="button" data-set="${set}" data-entity="${entity}" title="Back to the display setting" aria-label="Remove ${escapeHtml(name)}'s size">✕</button></li>`;
        })
        .join('');
}

function applyCodeSize(): void {
    const value = $<HTMLSelectElement>('code-size').value;
    const scale: IconSize | undefined = value === '' ? undefined : value === 'fit' ? 'fit' : Number(value);
    codeSizeNote = {key: fields.symbolSet! + fields.entityCode!, text: setIconSize(fields.symbolSet!, fields.entityCode!, scale) ?? ''};
    showBuilt();
}

// ── edit handles: the editor's allow, allowFor and chrome ──────────────────────────────────────

/** The Editing card's color pickers, with the editor's own colors as their defaults. */
const HANDLE_COLORS = {'handle-color': '#ff8c00', 'handle-outline': '#ffffff', 'handle-rotate-color': '#ff8c00', 'handle-resize-color': '#ff8c00', 'handle-center-color': '#ff8c00'} as const;

/** A #rrggbb color at an opacity. */
const translucent = (hex: string, alpha: number) => `rgba(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)}, ${alpha})`;

/** The editor's options from the Editing card. */
function handleOptions(): MilitaryEditorOptions {
    const landOnly = $<HTMLInputElement>('handle-land-only').checked;
    const color = (id: keyof typeof HANDLE_COLORS) => $<HTMLInputElement>(id).value;
    const scope = $<HTMLSelectElement>('handle-style').value === 'scope';
    const center = color('handle-center-color');
    $<HTMLInputElement>('handle-center-color').disabled = !scope;
    return {
        allow: {rotate: $<HTMLInputElement>('handle-rotate').checked, resize: $<HTMLInputElement>('handle-resize').checked},
        // Per symbol: direction and size only for land units (symbol set 10, positions 5-6).
        allowFor: landOnly ? (f, action) => (action !== 'rotate' && action !== 'resize') || f.properties.military.name.slice(4, 6) === '10' : undefined,
        chrome: {
            handleColor: color('handle-color'),
            handleOutlineColor: color('handle-outline'),
            rotateHandleColor: color('handle-rotate-color'),
            resizeHandleColor: color('handle-resize-color'),
            // The scope look: a see-through center with a reticle on the location, an arrow along the
            // direction, a square for size.
            ...(scope
                ? {
                      handles: {
                          anchor: {radiusPx: 11, fill: translucent(center, 0.18), stroke: center, strokeWidthPx: 2, cross: center},
                          rotate: {shape: 'arrow', radiusPx: 7},
                          resize: {shape: 'square', radiusPx: 5},
                      },
                  }
                : {}),
        },
    };
}

function resetHandles(): void {
    for (const [id, value] of Object.entries(HANDLE_COLORS)) $<HTMLInputElement>(id).value = value;
    $<HTMLSelectElement>('handle-style').value = 'default';
    for (const id of ['handle-rotate', 'handle-resize']) $<HTMLInputElement>(id).checked = true;
    $<HTMLInputElement>('handle-land-only').checked = false;
    handleColor = HANDLE_COLORS['handle-color'];
    applyHandles();
    saveDisplay();
}

function applyHandles(): void {
    if (!editor) return;
    const {chrome, ...options} = handleOptions();
    editor.setOptions(options);
    editor.setChrome(chrome ?? {});
}

// ── theme: light, dark or the system's ─────────────────────────────────────────────────────────

/** The page's light or dark look; `system` follows the operating system. The map's symbols are not affected. */
function applyTheme(): void {
    const theme = $<HTMLSelectElement>('theme').value;
    if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
    else delete document.documentElement.dataset.theme;
}

// ── the panel's tabs, the engine switch, Settings resets, the welcome note ─────────────────────

const TAB_KEY = 'military-symbols-sample:tab';
const WELCOME_KEY = 'military-symbols-sample:welcome-seen';

/** Shows one of the panel's tabs (Build, Examples, Performance), remembered for the next visit. */
function showTab(pane: string): void {
    for (const tab of document.querySelectorAll<HTMLButtonElement>('.tabs [role=tab]')) {
        const on = tab.dataset.pane === pane;
        tab.setAttribute('aria-selected', String(on));
        $(tab.dataset.pane!).hidden = !on;
    }
    try {
        localStorage.setItem(TAB_KEY, pane);
    } catch {
        // No storage: the page starts on Build next time.
    }
}

function restoreTab(): void {
    let pane: string | null = null;
    try {
        pane = localStorage.getItem(TAB_KEY);
    } catch {
        // No storage.
    }
    if (pane && document.querySelector(`.tabs [data-pane="${pane}"]`)) showTab(pane);
}

/** Short names for the engine switch over the map. */
const ENGINE_LABELS: Record<string, string> = {openlayers: 'OpenLayers', maplibre: 'MapLibre', maplibre3d: '3D'};

/** One button per engine the page offers (the hidden select keeps the choice, and the Settings keep it). */
function buildEngineSwitch(): void {
    $('engine-switch').innerHTML = [...$<HTMLSelectElement>('engine').options]
        .map((o) => `<button type="button" role="radio" data-engine="${o.value}" title="${escapeHtml(o.text)}">${escapeHtml(ENGINE_LABELS[o.value] ?? o.text)}</button>`)
        .join('');
}

function showEngineSwitch(): void {
    const value = $<HTMLSelectElement>('engine').value;
    for (const b of document.querySelectorAll<HTMLButtonElement>('#engine-switch button')) b.setAttribute('aria-checked', String(b.dataset.engine === value));
}

/** A Settings section back to the page's own values, applied and remembered as if each were changed. */
function resetSection(section: string): void {
    for (const el of $(section).querySelectorAll<HTMLInputElement | HTMLSelectElement>('input[id], select[id]')) {
        const value = DEFAULTS.get(el.id);
        if (value === undefined) continue;
        if (el instanceof HTMLInputElement && el.type === 'checkbox') el.checked = value as boolean;
        else el.value = value as string;
        el.dispatchEvent(new Event('input', {bubbles: true}));
        el.dispatchEvent(new Event('change', {bubbles: true}));
    }
}

/** The first visit's note over the map: what to do first. */
function showWelcome(): void {
    let seen = false;
    try {
        seen = localStorage.getItem(WELCOME_KEY) === '1';
    } catch {
        // No storage: shown each visit until dismissed.
    }
    $('welcome').hidden = seen;
}

function dismissWelcome(): void {
    $('welcome').hidden = true;
    try {
        localStorage.setItem(WELCOME_KEY, '1');
    } catch {
        // No storage.
    }
}

// ── remembered settings ─────────────────────────────────────────────────────────────────────────

/** The Display card's controls, remembered in this browser between visits. */
const DISPLAY_CONTROLS = ['theme', 'engine', 'color-mode', 'hq-staff', 'full-size-scale', 'text-scale', 'text-backdrop', 'text-color-mode', 'text-color', 'halo-color-mode', 'halo-color', 'box-color-mode', 'box-color', 'box-border-mode', 'box-border', 'box-opacity', 'stack-units', 'pairing-to-unit', 'size', 'show-frame', 'show-fill', 'show-icon', 'show-amplifiers', 'unfilled', 'bars', 'icon-scale', 'leader-lines', 'handle-style', 'handle-rotate', 'handle-resize', 'handle-land-only', ...Object.keys(HANDLE_COLORS), 'custom-icons-on', 'custom-layout', 'custom-readiness', 'custom-colors'];
const DISPLAY_KEY = 'military-symbols-sample:display';

function saveDisplay(): void {
    const values: Record<string, string | boolean> = {};
    for (const id of DISPLAY_CONTROLS) {
        const el = $<HTMLInputElement | HTMLSelectElement>(id);
        values[id] = el instanceof HTMLInputElement && el.type === 'checkbox' ? el.checked : el.value;
    }
    try {
        localStorage.setItem(DISPLAY_KEY, JSON.stringify(values));
    } catch {
        // No storage (a private window, blocked site data): the page works without remembering.
    }
}

function restoreDisplay(): void {
    let values: Record<string, unknown>;
    try {
        values = JSON.parse(localStorage.getItem(DISPLAY_KEY) ?? '{}');
    } catch {
        return;
    }
    for (const id of DISPLAY_CONTROLS) {
        const v = values[id];
        const el = $<HTMLInputElement | HTMLSelectElement>(id);
        if (el instanceof HTMLInputElement && el.type === 'checkbox' && typeof v === 'boolean') el.checked = v;
        else if (typeof v === 'string') el.value = v;
    }
    $('size-value').textContent = `${$<HTMLInputElement>('size').value} px`;
}

/** A few symbols around the National Training Center, to start with something on the map, and the house symbols. */
function addSamples(): void {
    for (const f of sampleFeatures()) collection.add(f);
    // Four companies at one location, in one bracket: each still selected, edited and moved on its own.
    collection.groupAtLocation(supportAreaFeatures().map((f) => collection.add(f)), {id: 'sample-bsa'});
    // The house symbols too, while their icons are registered (a code the standard lacks draws nothing otherwise).
    if ($<HTMLInputElement>('custom-icons-on').checked) for (const f of customSampleFeatures()) collection.add(f);
}

// ── files ───────────────────────────────────────────────────────────────────────────────────────

function saveGeoJSON(): void {
    const blob = new Blob([JSON.stringify(collection.toGeoJSON(), null, 2)], {type: 'application/geo+json'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'military-symbols.geojson';
    a.click();
    URL.revokeObjectURL(a.href);
}

async function openGeoJSON(file: File): Promise<void> {
    try {
        const {loaded, skipped} = collection.load(JSON.parse(await file.text()), {replace: true});
        history.reset();
        $('mode').textContent = `Opened ${loaded.length} symbols${skipped.length ? `; skipped ${skipped.length} (${skipped[0].reason})` : ''}.`;
    } catch (e) {
        $('mode').textContent = `Could not open ${file.name}: ${(e as Error).message}`;
    }
}

// ── wiring ──────────────────────────────────────────────────────────────────────────────────────

useAPP6B();
// An extra engine joins the engine choice (on a developer's machine only; see extraTypes.ts).
for (const e of demoEngines) $('engine').insertAdjacentHTML('beforeend', option(e.id, e.label));
buildEngineSwitch();
// Each Settings section's Reset goes back to these: the page's own values, read before the saved ones.
const DEFAULTS = new Map(DISPLAY_CONTROLS.map((id) => {
    const el = $<HTMLInputElement | HTMLSelectElement>(id);
    return [id, el instanceof HTMLInputElement && el.type === 'checkbox' ? el.checked : el.value] as const;
}));
restoreDisplay();
showEngineSwitch();
restoreTab();
showWelcome();
// An engine saved while an extra was loaded may not be offered now.
if (![...OWN_ENGINES, ...demoEngines.map((e) => e.id)].includes($<HTMLSelectElement>('engine').value)) $<HTMLSelectElement>('engine').value = 'openlayers';
applyTheme();
applyCustom();
restoreIconSizes();
// A registration redraws the map and the builder, and lists the house entities.
onExtensionsChange(() => {
    engine?.refresh();
    if (!isLetter(standard)) populateEntities();
    else showBuilt();
});
applyDisplay();
populateBuilder();
addSamples();
// The samples are where undo starts.
history.reset();
void startEngine($<HTMLSelectElement>('engine').value as EngineName, {center: [-116.6, 35.28], zoom: 10.6});
for (const id of DISPLAY_CONTROLS) $(id).addEventListener('change', saveDisplay);
$('size').addEventListener('input', saveDisplay);

for (const id of ['context', 'identity', 'status', 'hq', 'amp', 'entity', 'sector1', 'sector2', 'c-identity', 'c-status', 'c-hq', 'c-echelon']) $(id).addEventListener('change', readBuilder);
$('c-group').addEventListener('change', () => {
    // Another dimension starts with no modifiers: they belong to the units of a dimension.
    $<HTMLInputElement>('search').value = '';
    $<HTMLSelectElement>('c-hq').value = '-';
    $<HTMLSelectElement>('c-echelon').value = '-';
    readLetter();
});
for (const b of document.querySelectorAll<HTMLButtonElement>('#standard button')) b.addEventListener('click', () => setStandard(b.dataset.standard as Standard));
$('set').addEventListener('change', () => {
    fields = {...fields, symbolSet: $<HTMLSelectElement>('set').value, sector1: '00', sector2: '00', sector1Identifier: '0', sector2Identifier: '0'};
    $<HTMLInputElement>('search').value = '';
    populateEntities();
});
$('search').addEventListener('input', populateEntities);
$('sidc').addEventListener('change', readTypedSidc);
// While typing: once the code is as long as the chosen standard's (or any standard's), read it after a pause.
let typing: ReturnType<typeof setTimeout> | undefined;
$('sidc').addEventListener('input', () => {
    clearTimeout(typing);
    const length = $<HTMLInputElement>('sidc').value.trim().length;
    const complete = isLetter(standard) ? length === 15 : length === 30 || (standard === 'D' && length === 20) || length === 15;
    if (complete) typing = setTimeout(readTypedSidc, 250);
});
// A letter code keeps the standard it was built as (2525C, 2525B or APP-6(B)), whatever the switch says later.
$('place').addEventListener('click', () => editor?.startDrawing(builtSidc(), isLetter(standard) ? {letterStandard: letterStandardOf(standard)} : {}));
$('apply').addEventListener('click', applySelection);
$('pick-paired').addEventListener('click', startPick);
document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (picking) endPick();
    // The edit panel is not modal, so Esc is not its own: it closes it unless focus is in another dialog.
    else if ($<HTMLDialogElement>('edit-dialog').open && !(document.activeElement as HTMLElement | null)?.closest('dialog:not(#edit-dialog)')) $<HTMLDialogElement>('edit-dialog').close();
});
$('edit').addEventListener('click', openEditor);
// The stacking order: one place forward or back; with Shift, to the front or the back.
for (const [id, one, all] of [['forward', 'forward', 'front'], ['backward', 'backward', 'back']] as const) {
    $(id).addEventListener('click', (e) => {
        const selected = editor?.selectedId;
        if (!selected) return;
        collection.move(selected, (e as MouseEvent).shiftKey ? all : one);
        history.checkpoint();
    });
}
$('open-gallery').addEventListener('click', openGallery);
for (const tab of document.querySelectorAll<HTMLButtonElement>('.tabs [role=tab]')) tab.addEventListener('click', () => showTab(tab.dataset.pane!));
$('engine-switch').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-engine]');
    const select = $<HTMLSelectElement>('engine');
    if (!b || select.value === b.dataset.engine) return;
    select.value = b.dataset.engine!;
    select.dispatchEvent(new Event('change'));
});
$('engine').addEventListener('change', showEngineSwitch);
for (const b of document.querySelectorAll<HTMLButtonElement>('button[data-reset]')) b.addEventListener('click', () => resetSection(b.dataset.reset!));
$('welcome-close').addEventListener('click', dismissWelcome);
// Placing a symbol dismisses the note: its first step is done.
$('place').addEventListener('click', dismissWelcome);
// What the map is waiting for (place, pick) also shows under the Place button, where the eye is.
new MutationObserver(() => ($('place-hint').textContent = $('mode').textContent)).observe($('mode'), {childList: true, characterData: true, subtree: true});
$('theme').addEventListener('change', applyTheme);
$('open-settings').addEventListener('click', () => $<HTMLDialogElement>('settings-dialog').showModal());
// A click on the backdrop closes Settings, as Esc does.
$('settings-dialog').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) $<HTMLDialogElement>('settings-dialog').close();
});
for (const b of document.querySelectorAll<HTMLButtonElement>('#gallery-standard button'))
    b.addEventListener('click', () => {
        galleryStandard = b.dataset.standard as Standard;
        showGallery();
    });
$('gallery-identity').addEventListener('change', showGallery);
let gallerySearch: ReturnType<typeof setTimeout> | undefined;
$('gallery-search').addEventListener('input', () => {
    clearTimeout(gallerySearch);
    gallerySearch = setTimeout(showGallery, 200);
});
// A symbol picked in the gallery goes to the builder, as if its code were typed.
$('gallery-grid').addEventListener('click', (e) => {
    const cell = (e.target as HTMLElement).closest<HTMLElement>('.gallery-cell');
    if (!cell) return;
    $<HTMLInputElement>('sidc').value = cell.dataset.code!;
    readTypedSidc();
    $<HTMLDialogElement>('gallery').close();
});
// The dialogs move by their header, and keep where they were put.
for (const id of ['settings-dialog']) {
    const dialog = $<HTMLDialogElement>(id);
    const head = dialog.querySelector<HTMLElement>('.dialog-head')!;
    let start: {x: number; y: number; dx: number; dy: number} | undefined;
    const offset = {dx: 0, dy: 0};
    head.addEventListener('pointerdown', (e) => {
        if ((e.target as HTMLElement).closest('button')) return;
        start = {x: e.clientX, y: e.clientY, ...offset};
        head.setPointerCapture(e.pointerId);
        dialog.classList.add('dragging');
    });
    head.addEventListener('pointermove', (e) => {
        if (!start) return;
        // Kept on screen: the header stays reachable.
        const r = dialog.getBoundingClientRect();
        const maxX = (window.innerWidth - r.width) / 2 + r.width - 80;
        const maxY = (window.innerHeight - r.height) / 2 + r.height - 60;
        offset.dx = Math.max(-maxX, Math.min(maxX, start.dx + e.clientX - start.x));
        offset.dy = Math.max(-(window.innerHeight - r.height) / 2, Math.min(maxY, start.dy + e.clientY - start.y));
        dialog.style.setProperty('--dx', `${offset.dx}px`);
        dialog.style.setProperty('--dy', `${offset.dy}px`);
    });
    const end = () => {
        start = undefined;
        dialog.classList.remove('dragging');
    };
    head.addEventListener('pointerup', end);
    head.addEventListener('pointercancel', end);
}
$('selection-delete').addEventListener('click', () => {
    editor?.deleteSelected();
    showSelection();
});
$('map').addEventListener('dblclick', () => {
    if (editor?.selectedId) openEditor();
});
$('clear').addEventListener('click', () => {
    if (!collection.size) return;
    editor?.select(null);
    collection.clear();
    history.checkpoint();
    showSelection();
    $('mode').textContent = 'Cleared the map. Undo brings the symbols back.';
    setTimeout(() => {
        if ($('mode').textContent?.startsWith('Cleared')) $('mode').textContent = '';
    }, 3000);
});
$('delete').addEventListener('click', () => {
    editor?.deleteSelected();
    showSelection();
});
$('undo').addEventListener('click', () => history.undo());
$('redo').addEventListener('click', () => history.redo());
$('engine').addEventListener('change', () => void startEngine($<HTMLSelectElement>('engine').value as EngineName, engine?.viewState() ?? lastView));
$('zoom-in').addEventListener('click', () => engine?.zoomIn());
$('zoom-out').addEventListener('click', () => engine?.zoomOut());
// MapLibre 3D: tilt in steps, north up, and symbols on leader lines (lollipops) or laid on the ground.
$('tilt-up').addEventListener('click', () => engine?.tilt?.(15));
$('tilt-down').addEventListener('click', () => engine?.tilt?.(-15));
$('reset-north').addEventListener('click', () => engine?.resetNorth?.());
$('leader-lines').addEventListener('change', () => engine?.setLeaderLines?.($<HTMLInputElement>('leader-lines').checked));
for (const id of ['size', 'show-amplifiers', 'color-mode', 'hq-staff', 'full-size-scale', 'text-scale', 'text-backdrop', 'text-color-mode', 'text-color', 'halo-color-mode', 'halo-color', 'box-color-mode', 'box-color', 'box-border-mode', 'box-border', 'box-opacity', 'stack-units', 'pairing-to-unit', 'show-frame', 'show-fill', 'show-icon', 'unfilled', 'bars', 'icon-scale']) $(id).addEventListener('input', applyDisplay);
$('size').addEventListener('input', () => ($('size-value').textContent = `${$<HTMLInputElement>('size').value} px`));
for (const id of ['custom-icons-on', 'custom-layout', 'custom-readiness']) $(id).addEventListener('change', applyCustom);
$('code-size').addEventListener('change', applyCodeSize);
for (const id of ['handle-style', 'handle-rotate', 'handle-resize', 'handle-land-only']) $(id).addEventListener('change', applyHandles);
// Direction and size follow the handles' color until given one of their own.
let handleColor = $<HTMLInputElement>('handle-color').value;
$('handle-color').addEventListener('input', () => {
    const next = $<HTMLInputElement>('handle-color').value;
    for (const id of ['handle-rotate-color', 'handle-resize-color', 'handle-center-color']) if ($<HTMLInputElement>(id).value === handleColor) $<HTMLInputElement>(id).value = next;
    handleColor = next;
});
for (const id of Object.keys(HANDLE_COLORS)) $(id).addEventListener('input', applyHandles);
$('handle-reset').addEventListener('click', resetHandles);
$('code-sizes').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!b) return;
    setIconSize(b.dataset.set!, b.dataset.entity!, undefined);
    codeSizeNote = {key: '', text: ''};
    showBuilt();
});
$('custom-colors').addEventListener('change', () => {
    applyDisplay();
    showCustomIcons();
});
// A house icon goes to the builder in 2525E, as if its code were typed.
$('custom-icons').addEventListener('click', (e) => {
    const cell = (e.target as HTMLElement).closest<HTMLElement>('.gallery-cell');
    if (!cell) return;
    if (isLetter(standard) || standard === 'D') setStandard('E');
    $<HTMLInputElement>('sidc').value = cell.dataset.code!;
    readTypedSidc();
});
$('sim-start').addEventListener('click', toggleSimulation);
$('sim-count').addEventListener('input', () => ($('sim-count-value').textContent = Number($<HTMLInputElement>('sim-count').value).toLocaleString()));
// A new count or rate takes effect by restarting.
for (const id of ['sim-count', 'sim-rate'])
    $(id).addEventListener('change', () => {
        if (!simulation) return;
        toggleSimulation();
        toggleSimulation();
    });
$('save').addEventListener('click', saveGeoJSON);
$<HTMLInputElement>('open').addEventListener('change', (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (file) void openGeoJSON(file);
});

// For scripted checks of the page (a drive or the console): the store and the editor.
(window as unknown as {demo: unknown}).demo = {collection, get editor() {
    return editor;
}, get engine() {
    return engine;
}};
