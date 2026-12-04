#!/usr/bin/env node
/**
 * The boundary gate, run on source. `typecheck` and the tests both pass with a deep import in
 * place — the path resolves and neither tool has an opinion — so this states the rules once.
 *
 * 1. `@zaes/sidc` (packages/sidc) imports nothing outside itself.
 * 2. `@zaes/military-symbols`, by area of packages/military-symbols/src:
 *    - the root (everything outside the folders below): `@zaes/sidc` only. It draws SVG on its
 *      own, with no engine and no map library, so a host wanting only pictures pays for nothing else;
 *    - `map/` (`/map`): adds the engine's root, `@zaes/symbology-engine`;
 *    - `openlayers/`: `ol`, the engine's OpenLayers renderer, and `map/`;
 *    - `maplibre/`: the engine's MapLibre renderer, `maplibre-gl` for types only, and `map/`;
 *    - `editor/`: the engine's editor, `@zaes/symbology-editor`, and `map/`; no map library;
 *    - `2525d/` (2525D's drawings): the root only; `2525c/` (letter codes): `@zaes/sidc/2525c`, the
 *      root and `2525d/`; `2525b/` (2525B letter codes): the root and `2525c/`;
 *      `app6b/` (APP-6(B) letter codes): `2525c/` and `2525b/`;
 *    - `leaflet/`: `leaflet` for types only (Leaflet is passed in) and `map/`; `arcgis/`: `map/` only
 *      (the SDK autocasts plain objects); `picker/`: `@zaes/sidc` and the root (a page's DOM, when created).
 *    The root never reaches into the folders; a folder reaches the root and `map/` only.
 * 3. Nothing imports `@zaes/tactical-graphics`, `@zaes/metoc` or an add-on: other libraries are
 *    injected (a provider, a registered renderer), never imported. No other tier of the engine
 *    (Cesium, TAK) is imported here: those bind in the paid add-ons.
 * 4. Nothing names a deep path such as `@zaes/sidc/src/...`.
 * 5. Nothing published reads `document`, `window` or `process` at module scope.
 * 6. `src/demo/` (the sample page) imports the packages by name, never by path.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const problems = [];

const walk = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, {recursive: true}).filter((f) => f.endsWith('.ts')).map((f) => path.join(dir, f)) : []);
const importsOf = (text) => [...text.matchAll(/^\s*(?:import|export)\s+(type\s+)?[^'";]*?from\s+['"]([^'"]+)['"]/gm)].map((m) => ({typeOnly: !!m[1], spec: m[2]}));
const isOl = (s) => s === 'ol' || s.startsWith('ol/');
const isMapLibre = (s) => s === 'maplibre-gl' || s.startsWith('maplibre-gl/');
const isCesium = (s) => /^(cesium|@cesium)(\/|$)/.test(s);
const ENGINE = '@zaes/symbology-engine';
const PUBLISHED = new Set([
    '@zaes/sidc',
    '@zaes/sidc/catalog',
    '@zaes/sidc/2525c',
    '@zaes/sidc/cot',
    '@zaes/military-symbols',
    '@zaes/military-symbols/map',
    '@zaes/military-symbols/openlayers',
    '@zaes/military-symbols/maplibre',
    '@zaes/military-symbols/editor',
    '@zaes/military-symbols/2525d',
    '@zaes/military-symbols/2525c',
    '@zaes/military-symbols/2525b',
    '@zaes/military-symbols/app6b',
    '@zaes/military-symbols/leaflet',
    '@zaes/military-symbols/arcgis',
    '@zaes/military-symbols/picker',
    ENGINE,
    `${ENGINE}/openlayers`,
    `${ENGINE}/maplibre`,
    '@zaes/symbology-editor',
]);
const FOLDERS = ['map', 'openlayers', 'maplibre', 'editor', '2525d', '2525c', '2525b', 'leaflet', 'arcgis', 'picker', 'app6b'];

/** `sidc`, `root`, one of FOLDERS, or `demo`. */
function areaOf(rel) {
    const parts = rel.split('/');
    if (parts[0] === 'src' && parts[1] === 'demo') return 'demo';
    if (parts[0] !== 'packages') return null;
    if (parts[1] === 'sidc') return 'sidc';
    if (parts[1] === 'military-symbols') return FOLDERS.includes(parts[3]) ? parts[3] : 'root';
    return null;
}

const files = [...walk(path.join(root, 'src')), ...fs.readdirSync(path.join(root, 'packages')).flatMap((p) => walk(path.join(root, 'packages', p, 'src')))];

for (const file of files) {
    const rel = path.relative(root, file).replace(/\\/g, '/');
    const area = areaOf(rel);
    if (!area) continue;
    const text = fs.readFileSync(file, 'utf8');
    const isTest = rel.endsWith('.test.ts');
    const bad = (why) => problems.push(`${rel}: ${why}`);
    for (const {typeOnly, spec} of importsOf(text)) {
        if (spec.startsWith('.')) {
            const resolved = path.relative(root, path.resolve(path.dirname(file), spec)).replace(/\\/g, '/');
            const target = areaOf(resolved);
            if (area === 'demo') {
                if (target !== 'demo') bad(`reaches a package by path (${spec}); import it by name`);
            } else if (target !== area && !(FOLDERS.includes(area) && (target === 'root' || target === 'map')) && !(area === '2525c' && target === '2525d') && !(area === '2525b' && target === '2525c') && !(area === 'app6b' && (target === '2525c' || target === '2525b'))) bad(`reaches into ${target ?? 'another area'} by path (${spec})`);
            continue;
        }
        if (spec.startsWith('node:')) {
            if (!isTest && area !== 'demo') bad(`imports ${spec}; published code runs in browsers too`);
            continue;
        }
        if (spec.startsWith('@zaes/') && !PUBLISHED.has(spec)) bad(`imports ${spec}; other libraries are injected, never imported`);
        if (isCesium(spec)) bad(`imports ${spec}; Cesium binds in an add-on`);
        if (isTest || area === 'demo') continue;
        const sidc = spec === '@zaes/sidc' || spec === '@zaes/sidc/catalog';
        switch (area) {
            case 'sidc':
                bad(`@zaes/sidc imports ${spec}; it has no dependencies`);
                break;
            case 'root':
                if (!sidc) bad(`the root imports ${spec}; it draws SVG with @zaes/sidc alone`);
                break;
            case 'map':
                if (!sidc && spec !== ENGINE) bad(`map/ imports ${spec}`);
                break;
            case 'openlayers':
                if (!isOl(spec) && spec !== `${ENGINE}/openlayers`) bad(`openlayers/ imports ${spec}`);
                break;
            case 'maplibre':
                if (isMapLibre(spec) && !typeOnly) bad('imports maplibre-gl at run time; use `import type`');
                else if (!isMapLibre(spec) && spec !== `${ENGINE}/maplibre`) bad(`maplibre/ imports ${spec}`);
                break;
            case '2525d':
                bad(`2525d/ imports ${spec}; it only registers drawings with the root`);
                break;
            case '2525c':
                if (spec !== '@zaes/sidc/2525c') bad(`2525c/ imports ${spec}`);
                break;
            case 'leaflet':
                if (spec !== 'leaflet' || !typeOnly) bad(`leaflet/ imports ${spec}${spec === 'leaflet' ? ' at run time; Leaflet is passed in, use `import type`' : ''}`);
                break;
            case 'app6b':
                bad(`app6b/ imports ${spec}; it registers a variant of 2525b/`);
                break;
            case 'picker':
                if (!sidc) bad(`picker/ imports ${spec}; it builds on the root alone`);
                break;
            case 'arcgis':
                bad(`arcgis/ imports ${spec}; the SDK autocasts plain objects`);
                break;
            case '2525b':
                bad(`2525b/ imports ${spec}; it only registers its glyphs with 2525c/`);
                break;
            case 'editor':
                if (spec !== '@zaes/symbology-editor') bad(`editor/ imports ${spec}; it edits through the map host`);
                break;
        }
    }
    if (area !== 'demo' && !isTest) {
        text.split('\n').forEach((line, i) => {
            if (/^(const|let|var|export const|export let)\b.*\b(document|window|process)\b/.test(line) || /^(document|window|process)\./.test(line)) {
                problems.push(`${rel}:${i + 1}: reads a global at module load`);
            }
        });
    }
}

if (problems.length) {
    console.error('Layering violations:\n' + problems.map((p) => `  ${p}`).join('\n'));
    process.exit(1);
}
console.log(`Layering ok (${files.length} files).`);
