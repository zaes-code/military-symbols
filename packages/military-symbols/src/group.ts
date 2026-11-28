/**
 * Units at one location (MIL-STD-2525E 5.3.13, APP-6(E) 1.2.7 and Figure 1-11): the symbols one above
 * another, enclosed with a bracket, the location shown by a line from the bracket's middle.
 */
import {attrSafe, renderSymbol, type LetterStandard, type RenderedSymbol, type SymbolOptions} from './render.js';
import type {Amplifiers} from './amplifiers.js';

/**
 * One unit of a group: its code, or its code with amplifiers of its own (in place of the options') and, for a
 * letter code, the standard it is read as (in place of the options' `letterStandard`).
 */
export type GroupMember = string | {readonly sidc: string; readonly amplifiers?: Amplifiers; readonly letterStandard?: LetterStandard};

/** Units drawn at one location: one picture, its anchor at the end of the bracket's line. */
export interface RenderedGroup extends RenderedSymbol {
    /** Each code as drawn on its own, in the order given (top to bottom). */
    readonly members: readonly RenderedSymbol[];
}

const round = (v: number) => Math.round(v * 100) / 100;

/**
 * Draws several symbols at one location: listed top to bottom in the order given, their octagons' centers
 * on one vertical line, enclosed on the left by a bracket, with a line from the bracket's middle whose end
 * is the location (`anchor`). Every symbol takes the same options; a member given with amplifiers of its own
 * draws those in place of `options.amplifiers`, and a letter code its own `letterStandard`. With `centerOnAnchor`
 * the picture is a square with the location at its middle. A headquarters shows its own location by
 * its staff, so the standard groups units other than headquarters; one given is drawn, and `problems` says so.
 */
export function renderSymbolGroup(group: readonly GroupMember[], options: SymbolOptions = {}): RenderedGroup {
    const own = {...options, centerOnAnchor: false};
    const sidcs = group.map((m) => (typeof m === 'string' ? m : m.sidc));
    const members = group.map((m) =>
        renderSymbol(
            typeof m === 'string' ? m : m.sidc,
            typeof m === 'string' ? own : {...own, ...(m.amplifiers ? {amplifiers: m.amplifiers} : {}), ...(m.letterStandard ? {letterStandard: m.letterStandard} : {})},
        ),
    );
    const problems: string[] = [];
    members.forEach((m, i) => {
        for (const p of m.problems) problems.push(`symbol ${i + 1} (${sidcs[i]}): ${p}`);
        // A headquarters' anchor is its staff's foot, below the octagon.
        if (m.anchor.y > m.octagon.y + m.octagon.height + 1) problems.push(`symbol ${i + 1} (${sidcs[i]}) is a headquarters, whose staff shows its own location; the standard brackets units other than headquarters`);
    });
    const drawn = members.filter((m) => m.width > 0 && m.height > 0);
    const size = options.size ?? 50;
    if (!drawn.length) return {svg: '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0"/>', width: 0, height: 0, anchor: {x: 0, y: 0}, octagon: {x: 0, y: 0, width: 0, height: 0}, problems, fields: [], extensions: [], members};

    const line = Math.max(1, size * 0.05);
    const stub = size * 0.4; // the line from the bracket to the location
    const tick = size * 0.2; // the bracket's ends, toward the symbols
    const gap = size * 0.12; // between the bracket and the symbols, and between symbols
    const bracketX = stub + line / 2;
    const left = bracketX + gap;
    // Octagon centers on one line: the symbol reaching furthest left of its center sets it.
    const center = Math.max(...drawn.map((m) => m.octagon.x + m.octagon.width / 2));
    let y = line / 2 + gap / 2;
    let right = left;
    let body = '';
    for (const m of drawn) {
        const view = /viewBox="([^"]+)"/.exec(m.svg)![1]!.split(/\s+/).map(Number);
        const inner = m.svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
        const k = m.width / view[2]!;
        const x = left + center - (m.octagon.x + m.octagon.width / 2);
        body += `<g transform="translate(${round(x)} ${round(y)}) scale(${round(k * 1e4) / 1e4}) translate(${round(-view[0]!)} ${round(-view[1]!)})">${inner}</g>`;
        right = Math.max(right, x + m.width);
        y += m.height + gap;
    }
    const height = round(y - gap + gap / 2 + line / 2);
    const width = round(right + line);
    const mid = height / 2;
    // Written into the SVG as renderSymbol writes every option: escaped.
    const color = options.monochrome !== undefined ? attrSafe(String(options.monochrome)) : options.darkBackground && !options.unfilled ? '#FFFFFF' : '#000000';
    const t = line / 2;
    const bracket =
        `<path d="M${round(bracketX + tick)} ${round(t)}H${round(bracketX)}V${round(height - t)}H${round(bracketX + tick)}M${round(bracketX)} ${round(mid)}H0" ` +
        `fill="none" stroke="${color}" stroke-width="${round(line)}" stroke-linejoin="miter" stroke-linecap="butt"/>`;
    const first = drawn[0]!;
    const firstX = left + center - (first.octagon.x + first.octagon.width / 2);
    // A square round the location (the bracket line's end), for hosts that center an image on its point.
    const half = options.centerOnAnchor ? round(Math.max(width, mid, height - mid)) : 0;
    const [vx, vy, vw, vh] = half ? [-half, round(mid - half), 2 * half, 2 * half] : [0, 0, width, height];
    return {
        svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${vw}" height="${vh}" viewBox="${vx} ${vy} ${vw} ${vh}">${bracket}${body}</svg>`,
        width: vw,
        height: vh,
        anchor: {x: half, y: round(mid - vy)},
        octagon: {x: round(firstX + first.octagon.x - vx), y: round(line / 2 + gap / 2 + first.octagon.y - vy), width: first.octagon.width, height: first.octagon.height},
        problems,
        fields: [],
        extensions: [...new Set(members.flatMap((m) => m.extensions))],
        members,
    };
}
