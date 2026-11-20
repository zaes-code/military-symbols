/**
 * A symbol provider for libraries that draw a single-point symbol inside a larger graphic and ask
 * the host for it (a center symbol between a graphic's arms, for instance): given a SIDC and a size
 * in pixels, an image source. Structurally typed, so it fits any provider contract of that shape
 * without importing the library that asks.
 */
import {renderSymbol, type SymbolOptions} from './render.js';

export interface SymbolImageRequest {
    /** A 2525D/E SIDC. */
    readonly sidc: string;
    /** The on-screen size the symbol is wanted at, in CSS pixels (its larger side). */
    readonly sizePx: number;
}

export interface SymbolImage {
    /** A `data:image/svg+xml` URI. */
    readonly src: string;
    /** The on-screen size, in CSS pixels. */
    readonly sizePx: number;
}

/** An SVG string as a `data:` URI. */
export function svgDataUri(svg: string): string {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * A provider drawing each request with this library, its larger side `sizePx`. Returns undefined for
 * a code it cannot draw, so the asking library falls back to its own behavior.
 */
export function symbolImageProvider(options: SymbolOptions = {}): (request: SymbolImageRequest) => SymbolImage | undefined {
    return (request) => {
        const probe = renderSymbol(request.sidc, {...options, size: 100});
        if (!probe.width || !probe.height || probe.invalid) return undefined;
        const size = (100 * request.sizePx) / Math.max(probe.width, probe.height);
        const r = renderSymbol(request.sidc, {...options, size});
        return {src: svgDataUri(r.svg), sizePx: request.sizePx};
    };
}
