/**
 * One call for any SIDC. This package draws every single-point symbol; multipoint control measures
 * (set 25 lines and areas) and the METOC sets (45, 46) belong to other libraries, which a host
 * registers here. Nothing of theirs is imported: a host that registers nothing gets only what this
 * package draws.
 */
import {parseSidc, type Sidc} from '@zaes/sidc';

/** What another library draws a SIDC as. Its output is that library's own; the router only routes. */
export interface ExternalRenderer<Out = unknown> {
    /** A short name for messages, such as the library's package name. */
    readonly name: string;
    /** Whether this renderer draws the given SIDC (for example, only set 25 lines and areas). */
    accepts(sidc: Sidc): boolean;
    render(sidc: Sidc, options?: unknown): Out;
}

/** Numeric symbol sets whose symbols are drawn elsewhere (or not at all), and by whom by default. */
export const EXTERNAL_SETS: Readonly<Record<string, string>> = {
    '45': 'METOC (Atmospheric)',
    '46': 'METOC (Oceanographic)',
    '47': 'nothing: Meteorological Space has only a hierarchy entry (2525E Table M-IV)',
};

const renderers: ExternalRenderer[] = [];

/** Registers a renderer for SIDCs another library draws. The latest registration wins. */
export function registerExternalRenderer(renderer: ExternalRenderer): () => void {
    renderers.unshift(renderer);
    return () => {
        const i = renderers.indexOf(renderer);
        if (i >= 0) renderers.splice(i, 1);
    };
}

/** The registered renderer that accepts this SIDC, if any. */
export function externalRendererFor(sidc: Sidc | string): ExternalRenderer | undefined {
    const parsed = typeof sidc === 'string' ? parseSidc(sidc) : {ok: true as const, sidc};
    if (!parsed.ok) return undefined;
    return renderers.find((r) => r.accepts(parsed.sidc));
}
