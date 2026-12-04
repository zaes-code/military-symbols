/**
 * @zaes/military-symbols — MIL-STD-2525C/D/E and APP-6 single-point symbols: frames, icons,
 * modifiers and amplifiers, drawn from the standards.
 *
 * @module @zaes/military-symbols
 */
export {registerExternalRenderer, externalRendererFor, EXTERNAL_SETS, type ExternalRenderer} from './router.js';
export {amplifierFields, renderSymbol, type AmplifierField, type SymbolOptions, type RenderedSymbol, type LetterStandard} from './render.js';
export type {ColorMode, IdentityColors, IdentityKey} from './colors.js';
export {
    registerIcons,
    registerLayout,
    registerDecorator,
    registeredEntities,
    extensionsVersion,
    refreshExtensions,
    onExtensionsChange,
    type Box,
    type Decorator,
    type DecoratorContext,
    type ExtensionStandard,
    type IconFit,
    type IconRegistration,
    type IconStyle,
    type LayoutRegistration,
    type RegisterIconsOptions,
} from './extensions.js';
export {svgBounds, svgIssues} from './svgBounds.js';
export {renderSymbolGroup, type GroupMember, type RenderedGroup} from './group.js';
export {symbolElement, svgElement, type SymbolElement} from './element.js';
export {symbolImageProvider, svgDataUri, type SymbolImage, type SymbolImageRequest} from './provider.js';
export {
    drawSymbol,
    drawRendered,
    symbolCanvas,
    symbolDataUrl,
    symbolPngDataUrl,
    type DrawSymbolOptions,
    type SymbolCanvas,
    type SymbolCanvasContext,
    type SymbolCanvasOptions,
    type SymbolDataUrl,
} from './canvas.js';
export {
    buildSymbolAtlas,
    deckIconMapping,
    atlasImage,
    atlasIconOffset,
    symbolBitmap,
    type AtlasEntry,
    type AtlasOptions,
    type AtlasSymbol,
    type SymbolAtlas,
} from './atlas.js';
export {AMPLIFIER_SPECS, validateAmplifier, type AmplifierSpec, type AmplifierValue} from './amplifiers.js';
export {LAYOUTS as AMPLIFIER_LAYOUTS, MAX_LENGTH as AMPLIFIER_MAX_LENGTH, type Amplifiers, type AreaOfUncertainty, type GraphicField, type DeadReckoningTrailer, type PairingLine} from './amplifiers.js';

/** The standards a symbol can be drawn as. */
export type SymbolStandard = '2525B' | '2525C' | '2525D' | '2525E' | 'APP-6D' | 'APP-6E';

export const SUPPORTED_STANDARDS: readonly SymbolStandard[] = ['2525B', '2525C', '2525D', '2525E', 'APP-6D', 'APP-6E'];
