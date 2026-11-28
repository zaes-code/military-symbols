/**
 * A symbol as an `<svg>` element, for pages that place elements rather than markup.
 */
import {renderSymbol, type RenderedSymbol, type SymbolOptions} from './render.js';

/** A rendered symbol and its `<svg>` element. */
export interface SymbolElement extends RenderedSymbol {
    readonly element: SVGSVGElement;
}

/**
 * Draws a symbol as an `<svg>` element made in `doc` (the page's document by default), with everything
 * `renderSymbol` returns. A new element each call; the caller places it. Needs a document: in a worker,
 * draw on an OffscreenCanvas with `drawSymbol` instead.
 */
export function symbolElement(sidc: string, options: SymbolOptions = {}, doc: Document | undefined = globalThis.document): SymbolElement {
    const rendered = renderSymbol(sidc, options);
    return {...rendered, element: svgElement(rendered.svg, doc)};
}

/** An `<svg>` string as an element of `doc`. */
export function svgElement(svg: string, doc: Document | undefined = globalThis.document): SVGSVGElement {
    if (!doc) throw new Error('symbolElement needs a document: pass one, or use drawSymbol on an OffscreenCanvas in a worker');
    // A template's HTML parser puts inline <svg> markup in the SVG namespace.
    const template = doc.createElement('template');
    template.innerHTML = svg;
    const element = template.content.firstElementChild;
    if (!element || element.localName !== 'svg') throw new Error('not an <svg> element');
    return doc.importNode(element, true) as SVGSVGElement;
}
