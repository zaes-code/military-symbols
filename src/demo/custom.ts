/**
 * The sample page's custom symbols: a host's own icons, amplifier layout, decorator and colors, each
 * registered with the extension API and switched on and off from the Custom symbols card.
 */
import {registerDecorator, registerIcons, registerLayout, type IconRegistration, type SymbolOptions} from '@zaes/military-symbols';

const LINE = 'fill="none" stroke="black" stroke-width="7"';

/** House colors: darker lines and a light fill per identity, lines a third heavier. */
export const HOUSE_COLORS: Pick<SymbolOptions, 'frameColor' | 'fillColor' | 'lineWeight'> = {
    frameColor: {friend: '#00507a', hostile: '#8a0000', neutral: '#006b00', unknown: '#7a6a00', suspect: '#8a5a00'},
    fillColor: {friend: 'rgba(0,168,220,0.22)', hostile: 'rgba(255,48,49,0.22)', neutral: 'rgba(0,226,0,0.22)', unknown: 'rgba(255,255,0,0.3)', suspect: 'rgba(255,188,1,0.3)'},
    lineWeight: 4 / 3,
};

/**
 * Three house icons, each in its own 100 x 100 box and fitted to the main sector. They carry the house
 * colors as their own style, so they keep them on the map among standard symbols in doctrinal colors.
 */
export const HOUSE_ICONS: readonly (IconRegistration & {set: string; entity: string; name: string})[] = [
    {
        set: '10',
        entity: '199900',
        name: 'Drone Team',
        path: ['House', 'Drone Team'],
        viewBox: [0, 0, 100, 100],
        style: HOUSE_COLORS,
        svg:
            `<path d="M27 27 73 73M73 27 27 73" ${LINE}/>` +
            ['18 18', '82 18', '18 82', '82 82'].map((c) => `<circle cx="${c.split(' ')[0]}" cy="${c.split(' ')[1]}" r="14" ${LINE}/>`).join('') +
            '<rect x="39" y="39" width="22" height="22" fill="black"/>',
    },
    {
        set: '10',
        entity: '199901',
        name: 'Counter-UAS Team',
        path: ['House', 'Counter-UAS Team'],
        viewBox: [0, 0, 100, 100],
        style: HOUSE_COLORS,
        svg: `<circle cx="50" cy="50" r="34" ${LINE}/><path d="M50 2v30M50 68v30M2 50h30M68 50h30" ${LINE}/><circle cx="50" cy="50" r="9" fill="black"/>`,
    },
    {
        set: '15',
        entity: '199900',
        name: 'Mesh Radio Node',
        path: ['House', 'Mesh Radio Node'],
        viewBox: [0, 0, 100, 100],
        style: HOUSE_COLORS,
        svg: `<path d="M50 40 32 98M50 40 68 98M39 76h22" ${LINE}/><path d="M36 30a20 20 0 0 1 28 0M24 16a36 36 0 0 1 52 0" ${LINE}/><circle cx="50" cy="40" r="6" fill="black"/>`,
    },
];

/** The house layout for land units: the unit's name and higher formation left, target number and notes right. */
const LAYOUT = {name: 'house', frameShapes: ['3'], left: [['T'], ['M'], ['W']], right: [['AP'], ['H'], ['G']]} as const;

/** A readiness dot at the octagon's upper right, on land units: green, 7 px across at any size. */
const READINESS = {
    name: 'readiness',
    accepts: (sidc: {symbolSet: string}) => sidc.symbolSet === '10',
    draw: ({octagon, unitsPerPixel}: {octagon: readonly number[]; unitsPerPixel: number}) =>
        `<circle cx="${octagon[0] + octagon[2] - 6 * unitsPerPixel}" cy="${octagon[1] + 6 * unitsPerPixel}" r="${3.5 * unitsPerPixel}" fill="rgb(0,170,0)" stroke="white" stroke-width="${unitsPerPixel}"/>`,
};

export type CustomPart = 'icons' | 'layout' | 'readiness';

const active = new Map<CustomPart, () => void>();

/** Registers or undoes one part of the house style. */
export function setCustom(part: CustomPart, on: boolean): void {
    if (on === active.has(part)) return;
    if (!on) {
        active.get(part)!();
        active.delete(part);
        return;
    }
    const undo = part === 'icons' ? registerIcons(HOUSE_ICONS, {name: 'house'}) : part === 'layout' ? registerLayout(LAYOUT) : registerDecorator(READINESS);
    active.set(part, undo);
}

// ── icon sizes per code: registerIcons with style.iconScale ─────────────────────────────────────

export type IconSize = number | 'fit';

const SIZES_KEY = 'military-symbols-sample:icon-sizes';
const sized = new Map<string, {set: string; entity: string; scale: IconSize; undo: () => void}>();

/** The icon size registered for a code, if any. */
export function iconSizeOf(set: string, entity: string): IconSize | undefined {
    return sized.get(set + entity)?.scale;
}

/** Every code with its own icon size, in the order they were sized. */
export function iconSizes(): readonly {set: string; entity: string; scale: IconSize}[] {
    return [...sized.values()].map(({set, entity, scale}) => ({set, entity, scale}));
}

/**
 * Gives a code its own icon size, or (no scale) hands it back to the display options. Returns why the
 * library refused it, if it did: the code is left as it was.
 */
export function setIconSize(set: string, entity: string, scale: IconSize | undefined): string | undefined {
    const key = set + entity;
    const before = sized.get(key);
    if (scale === undefined) {
        before?.undo();
        sized.delete(key);
        saveSizes();
        return undefined;
    }
    try {
        // The new registration first: if it is refused, the one before stays.
        const undo = registerIcons([{set, entity, override: true, style: {iconScale: scale}}], {name: 'icon size'});
        before?.undo();
        sized.delete(key);
        sized.set(key, {set, entity, scale, undo});
        saveSizes();
        return undefined;
    } catch (e) {
        return String((e as Error).message).replace(/^registerIcons: entry \d+ \([^)]*\): /, '');
    }
}

function saveSizes(): void {
    try {
        localStorage.setItem(SIZES_KEY, JSON.stringify(iconSizes()));
    } catch {
        // No storage: sizes last until the page is reloaded.
    }
}

/** The sizes saved in this browser, registered again. */
export function restoreIconSizes(): void {
    let saved: unknown;
    try {
        saved = JSON.parse(localStorage.getItem(SIZES_KEY) ?? '[]');
    } catch {
        return;
    }
    if (!Array.isArray(saved)) return;
    for (const s of saved) if (s && typeof s.set === 'string' && typeof s.entity === 'string' && (s.scale === 'fit' || typeof s.scale === 'number')) setIconSize(s.set, s.entity, s.scale);
}
