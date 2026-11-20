import {describe, expect, it} from 'vitest';
import {editorOverlay} from '@zaes/symbology-editor';
import {MilitaryCollection, type MilitaryFeature, type ViewAdapter} from '@zaes/military-symbols/map';
import {MILITARY_CHROME, MilitarySymbolsInteraction} from '@zaes/military-symbols/editor';

// A flat view: one CSS pixel a hundredth of a degree, y down.
const view: ViewAdapter = {
    toPixel: (ll) => [ll[0] * 100, -ll[1] * 100],
    toLonLat: (px) => [px[0] / 100, -px[1] / 100],
};
const LAND = '130310000012110000000000000000';
const AIR = '130301000011010000000000000000';
const RES = 1000;

function placed(options: ConstructorParameters<typeof MilitarySymbolsInteraction>[2] = {}) {
    const collection = new MilitaryCollection();
    const editor = new MilitarySymbolsInteraction(collection, view, options);
    const add = (name: string, lon: number) => collection.add({type: 'Feature', geometry: {type: 'Point', coordinates: [lon, 0]}, properties: {military: {name}}} as MilitaryFeature);
    return {collection, editor, land: add(LAND, 0), air: add(AIR, 5)};
}
const kinds = (editor: MilitarySymbolsInteraction) => editor.overlay().handles.map((h) => h.kind).sort();

describe('MilitarySymbolsInteraction handles', () => {
    it('offers the direction and size handles by default, and hides them with allow', () => {
        const {editor, land} = placed();
        editor.select(land);
        expect(kinds(editor)).toEqual(['resize', 'rotate', 'vertex']);
        editor.setOptions({allow: {rotate: false, resize: false}});
        expect(kinds(editor)).toEqual(['vertex']);
    });

    it('hides them for some symbols with allowFor', () => {
        const {editor, land, air} = placed({allowFor: (f, action) => (action !== 'rotate' && action !== 'resize') || f.properties.military.name.slice(4, 6) === '10'});
        editor.select(land);
        expect(kinds(editor)).toEqual(['resize', 'rotate', 'vertex']);
        editor.select(air);
        expect(kinds(editor)).toEqual(['vertex']);
    });

    it('draws the handles as chrome says, over the default, and setChrome changes them', () => {
        const {editor, land} = placed({chrome: {handles: {anchor: {cross: true}, rotate: {shape: 'arrow'}}}});
        editor.select(land);
        let handles = editorOverlay(editor, RES).handles;
        expect(handles.find((h) => h.cross)).toMatchObject({fill: MILITARY_CHROME.handleColor, cross: 'white'});
        expect(handles.find((h) => h.shape === 'arrow')).toMatchObject({rotation: 0});
        editor.setChrome({handleColor: 'navy', handles: {resize: {shape: 'square'}}});
        handles = editorOverlay(editor, RES).handles;
        expect(handles.some((h) => h.cross || h.shape === 'arrow')).toBe(false);
        expect(handles.find((h) => h.shape === 'square')).toMatchObject({fill: 'navy'});
    });
});
