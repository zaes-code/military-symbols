/**
 * @zaes/military-symbols/picker — a symbol picker for a page: a search over the catalog's names and
 * codes, a symbol set filter, an identity choice and a grid of the symbols drawn, in the chosen
 * identity. Picking one calls `onPick` with its code. No framework; it builds its own DOM inside the
 * element given, and touches the page only when created.
 *
 *   const picker = createSymbolPicker(document.getElementById('symbols'), {onPick: (sidc) => place(sidc)});
 *
 * Every 2525E icon, frame and single point is listed; `standard: '2525D'` writes 2525D codes (version 11)
 * and leaves out what 2525D lacks once `use2525D()` has loaded its drawings. Styled with CSS custom
 * properties (`--zms-picker-*`), light and dark by the page's color scheme.
 *
 * @module @zaes/military-symbols/picker
 */
import {formatNumericSidc, SYMBOL_SETS, STANDARD_IDENTITIES} from '@zaes/sidc';
import {listEntities, type Entity} from '@zaes/sidc/catalog';
import {extensionsVersion, onExtensionsChange, registeredEntities} from '../extensions.js';
import {renderSymbol, type SymbolOptions} from '../render.js';

export interface SymbolPickerOptions {
    /** Called with the picked symbol's code. */
    readonly onPick: (sidc: string, entity: Entity) => void;
    /** The codes written: 2525E (version 15, 30 digits; default) or 2525D (version 11, 20 digits). */
    readonly standard?: '2525E' | '2525D';
    /** Standard identity (position 4) the symbols are drawn and coded in. Default '3', friend. */
    readonly identity?: string;
    /** Symbol sets offered; default every set this library draws. */
    readonly symbolSets?: readonly string[];
    /** Thumbnail size: the octagon's height in pixels. Default 40. */
    readonly size?: number;
    /** Display options the thumbnails draw with (color mode, fill, house style). */
    readonly display?: Omit<SymbolOptions, 'size' | 'amplifiers'>;
    /** Show the identity choice. Default true. */
    readonly identityControl?: boolean;
}

export interface SymbolPicker {
    /** The search text; setting it filters the grid. */
    search(text: string): void;
    setIdentity(identity: string): void;
    setSymbolSet(set: string | undefined): void;
    /** Removes the picker's DOM. */
    destroy(): void;
}

const DRAWN_SETS = ['01', '02', '05', '06', '10', '11', '15', '20', '25', '27', '30', '35', '36', '40', '50', '60'];
const STYLE_ID = 'zms-picker-style';
const CSS = `
.zms-picker{--zms-picker-bg:#fff;--zms-picker-fg:#1a1a1a;--zms-picker-muted:#666;--zms-picker-line:#d0d0d0;--zms-picker-hover:#eef3ff;--zms-picker-focus:#2563eb;--zms-picker-tile:transparent;
display:flex;flex-direction:column;gap:8px;min-height:0;height:100%;font:13px/1.3 system-ui,sans-serif;color:var(--zms-picker-fg);background:var(--zms-picker-bg)}
/* Symbols are drawn for a light ground (black lines, Table XV fills): on a dark page each sits on a light tile. */
@media (prefers-color-scheme:dark){.zms-picker{--zms-picker-bg:#1c1d21;--zms-picker-fg:#ececec;--zms-picker-muted:#a0a0a0;--zms-picker-line:#3a3d44;--zms-picker-hover:#2a3142;--zms-picker-focus:#7aa2ff;--zms-picker-tile:#e9eaec}}
.zms-picker__bar{display:flex;flex-wrap:wrap;gap:6px}
.zms-picker__bar input,.zms-picker__bar select{font:inherit;color:inherit;background:transparent;border:1px solid var(--zms-picker-line);border-radius:4px;padding:5px 7px;min-width:0}
.zms-picker__bar input{flex:1 1 160px}
.zms-picker__count{color:var(--zms-picker-muted);font-size:12px}
.zms-picker__grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));align-content:start;gap:4px;overflow:auto;min-height:0;flex:1}
.zms-picker__cell{display:flex;flex-direction:column;align-items:center;gap:4px;padding:6px 4px;border:1px solid transparent;border-radius:4px;background:none;color:inherit;font:inherit;cursor:pointer;text-align:center}
.zms-picker__cell:hover{background:var(--zms-picker-hover)}
.zms-picker__cell:focus-visible{outline:2px solid var(--zms-picker-focus);outline-offset:-2px}
.zms-picker__art{display:flex;align-items:center;justify-content:center;height:64px;width:100%;border-radius:4px;background:var(--zms-picker-tile)}
.zms-picker__art svg{max-width:88px;max-height:64px}
.zms-picker__name{font-size:11px;line-height:1.2;max-height:2.4em;overflow:hidden;color:var(--zms-picker-muted)}
`;

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A picker inside `element`. */
export function createSymbolPicker(element: HTMLElement, options: SymbolPickerOptions): SymbolPicker {
    const doc = element.ownerDocument;
    if (!doc.getElementById(STYLE_ID)) {
        const style = doc.createElement('style');
        style.id = STYLE_ID;
        style.textContent = CSS;
        doc.head.append(style);
    }
    const sets = (options.symbolSets ?? DRAWN_SETS).filter((s) => DRAWN_SETS.includes(s));
    const d = options.standard === '2525D';
    let identity = options.identity ?? '3';
    let set: string | undefined;
    let query = '';
    let run = 0;

    const root = doc.createElement('div');
    root.className = 'zms-picker';
    const setName = (v: string) => SYMBOL_SETS.find((s) => s.value === v)?.name ?? v;
    root.innerHTML = `<div class="zms-picker__bar">
        <input type="search" placeholder="Search symbols" aria-label="Search symbols">
        <select aria-label="Symbol set"><option value="">All symbol sets</option>${sets.map((s) => `<option value="${escape(s)}">${escape(s)} ${escape(setName(s))}</option>`).join('')}</select>
        ${options.identityControl === false ? '' : `<select aria-label="Identity">${STANDARD_IDENTITIES.map((i) => `<option value="${escape(i.value)}">${escape(i.name)}</option>`).join('')}</select>`}
    </div><div class="zms-picker__count" aria-live="polite"></div><div class="zms-picker__grid" role="list"></div>`;
    element.append(root);
    const [searchBox, setBox, identityBox] = Array.from(root.querySelectorAll<HTMLInputElement & HTMLSelectElement>('input, select'));
    const count = root.querySelector<HTMLElement>('.zms-picker__count')!;
    const grid = root.querySelector<HTMLElement>('.zms-picker__grid')!;
    if (identityBox) identityBox.value = identity;

    // Every pickable entity, with its text to search: the catalog's, and a host's registered ones (one
    // named for a standard code takes its place), listed again when the registrations change.
    let all: {entity: Entity; text: string}[] = [];
    let listed = -1;
    const list = () => {
        if (listed === extensionsVersion()) return all;
        listed = extensionsVersion();
        const host = new Map(registeredEntities().map((e) => [`${e.symbolSet}${e.code}`, e]));
        all = [];
        for (const s of sets) {
            const entities = listEntities({symbolSet: s}).map((e) => host.get(`${e.symbolSet}${e.code}`) ?? e);
            const known = new Set(entities.map((e) => e.code));
            for (const e of host.values()) if (e.symbolSet === s && !known.has(e.code)) entities.push(e);
            for (const e of entities) {
                if (e.kind !== 'icon' && e.kind !== 'point' && e.kind !== 'frame') continue;
                all.push({entity: e, text: `${e.symbolSet} ${e.code} ${e.symbolSet}${e.code} ${e.path.join(' ')}`.toLowerCase()});
            }
        }
        return all;
    };
    const codeOf = (e: Entity) => {
        const code = formatNumericSidc({version: d ? '11' : '15', standardIdentity: identity, symbolSet: e.symbolSet, entityCode: e.code});
        return d ? code.slice(0, 20) : code;
    };

    const show = () => {
        const mine = ++run;
        const words = query.toLowerCase().split(/\s+/).filter(Boolean);
        const shownList = list().filter(({entity, text}) => (!set || entity.symbolSet === set) && words.every((w) => text.includes(w)));
        grid.innerHTML = '';
        let i = 0;
        let shown = 0;
        // In chunks, so the page answers while hundreds are drawn (setTimeout: a hidden page runs no frames).
        const step = () => {
            if (mine !== run) return;
            const html: string[] = [];
            for (const end = Math.min(i + 80, shownList.length); i < end; i++) {
                const e = shownList[i].entity;
                const sidc = codeOf(e);
                const r = renderSymbol(sidc, {...options.display, size: options.size ?? 40});
                // A symbol the chosen standard does not draw (2525D lacks a few) is left out.
                if (!r.svg || !r.width || r.invalid || r.problems.some((p) => p.startsWith('no drawing'))) continue;
                shown++;
                const name = e.path.join(' › ');
                html.push(`<button type="button" class="zms-picker__cell" role="listitem" data-i="${i}" title="${escape(`${name}\n${sidc}`)}"><span class="zms-picker__art">${r.svg}</span><span class="zms-picker__name">${escape(e.path.slice(-2).join(' › '))}</span></button>`);
            }
            grid.insertAdjacentHTML('beforeend', html.join(''));
            count.textContent = `${shown} symbol${shown === 1 ? '' : 's'}${i < shownList.length ? '…' : ''}`;
            if (i < shownList.length) setTimeout(step, 0);
        };
        step();
        current = shownList;
    };
    let current: typeof all = [];
    // Registrations made while the picker is open show at once.
    const stopListening = onExtensionsChange(() => show());

    grid.addEventListener('click', (ev) => {
        const cell = (ev.target as HTMLElement).closest<HTMLElement>('.zms-picker__cell');
        const item = cell && current[Number(cell.dataset.i)];
        if (item) options.onPick(codeOf(item.entity), item.entity);
    });
    let typing: ReturnType<typeof setTimeout> | undefined;
    searchBox.addEventListener('input', () => {
        clearTimeout(typing);
        typing = setTimeout(() => {
            query = searchBox.value;
            show();
        }, 150);
    });
    setBox.addEventListener('change', () => {
        set = setBox.value || undefined;
        show();
    });
    identityBox?.addEventListener('change', () => {
        identity = identityBox.value;
        show();
    });
    show();

    return {
        search(text) {
            searchBox.value = text;
            query = text;
            show();
        },
        setIdentity(next) {
            identity = next;
            if (identityBox) identityBox.value = next;
            show();
        },
        setSymbolSet(next) {
            set = next && sets.includes(next) ? next : undefined;
            setBox.value = set ?? '';
            show();
        },
        destroy() {
            run++;
            clearTimeout(typing);
            stopListening();
            root.remove();
        },
    };
}
