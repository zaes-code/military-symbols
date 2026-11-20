import {defineConfig} from 'vitest/config';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';

const pkg = (p: string) => fileURLToPath(new URL(`./packages/${p}`, import.meta.url));
/**
 * The engine's packages: from source when the sibling checkout `../symbology-engine` is there (as
 * package.json links it); otherwise, as in a clone of the published repository, the installed
 * packages from npm, which resolve without an alias.
 */
const engine = (p: string) => fileURLToPath(new URL(`../symbology-engine/packages/${p}`, import.meta.url));
const engineSource = fs.existsSync(engine('engine/src/index.ts'));

// The demo and the tests import the packages by their published names. Anchored regexes: a plain
// `{name: path}` alias is a prefix match and would send `@zaes/sidc/catalog` to `index.ts/catalog`.
// tsconfig.json `paths` and check-layering's PUBLISHED state the same names; keep the three in step.
const alias = [
    {find: /^@zaes\/sidc$/, replacement: pkg('sidc/src/index.ts')},
    {find: /^@zaes\/sidc\/catalog$/, replacement: pkg('sidc/src/catalog/index.ts')},
    {find: /^@zaes\/military-symbols$/, replacement: pkg('military-symbols/src/index.ts')},
    {find: /^@zaes\/military-symbols\/map$/, replacement: pkg('military-symbols/src/map/index.ts')},
    {find: /^@zaes\/military-symbols\/openlayers$/, replacement: pkg('military-symbols/src/openlayers/index.ts')},
    {find: /^@zaes\/military-symbols\/maplibre$/, replacement: pkg('military-symbols/src/maplibre/index.ts')},
    {find: /^@zaes\/military-symbols\/editor$/, replacement: pkg('military-symbols/src/editor/index.ts')},
    {find: /^@zaes\/military-symbols\/2525d$/, replacement: pkg('military-symbols/src/2525d/index.ts')},
    {find: /^@zaes\/military-symbols\/2525c$/, replacement: pkg('military-symbols/src/2525c/index.ts')},
    {find: /^@zaes\/military-symbols\/2525b$/, replacement: pkg('military-symbols/src/2525b/index.ts')},
    {find: /^@zaes\/military-symbols\/leaflet$/, replacement: pkg('military-symbols/src/leaflet/index.ts')},
    {find: /^@zaes\/military-symbols\/arcgis$/, replacement: pkg('military-symbols/src/arcgis/index.ts')},
    {find: /^@zaes\/military-symbols\/picker$/, replacement: pkg('military-symbols/src/picker/index.ts')},
    {find: /^@zaes\/military-symbols\/app6b$/, replacement: pkg('military-symbols/src/app6b/index.ts')},
    {find: /^@zaes\/sidc\/2525c$/, replacement: pkg('sidc/src/2525c/index.ts')},
    ...(engineSource
        ? [
              {find: /^@zaes\/symbology-engine$/, replacement: engine('engine/src/index.ts')},
              {find: /^@zaes\/symbology-engine\/openlayers$/, replacement: engine('engine/src/openlayers/index.ts')},
              {find: /^@zaes\/symbology-engine\/maplibre$/, replacement: engine('engine/src/maplibre/index.ts')},
              {find: /^@zaes\/symbology-editor$/, replacement: engine('engine-editor/src/index.ts')},
          ]
        : []),
];

/** The aliases as a resolver that answers before package `exports`, so the demo always runs source, never a stale dist/. */
const sourceFirst = {
    name: 'military-symbols-source-first',
    enforce: 'pre' as const,
    resolveId(id: string) {
        return alias.find((a) => a.find.test(id))?.replacement ?? null;
    },
};

export default defineConfig({
    base: process.env.PUBLIC_URL ? `${process.env.PUBLIC_URL.replace(/\/$/, '')}/` : '/',
    plugins: [sourceFirst],
    // One copy of each map library: the engine's source sits in a sibling checkout with its own
    // node_modules, and a layer from one OpenLayers cannot be added to a map from another.
    resolve: {alias, dedupe: ['ol', 'maplibre-gl']},
    server: {port: 3300},
    // Load-bearing: Vite's default outDir is dist/, which is the published library; and build/verify
    // holds the verification pages, which emptying build/ would delete.
    // The sample page and the map-library examples.
    build: {
        outDir: 'build/site',
        emptyOutDir: true,
        rollupOptions: {input: {main: fileURLToPath(new URL('./index.html', import.meta.url)), leaflet: fileURLToPath(new URL('./examples/leaflet.html', import.meta.url)), arcgis: fileURLToPath(new URL('./examples/arcgis.html', import.meta.url)), picker: fileURLToPath(new URL('./examples/picker.html', import.meta.url))}},
    },
    test: {
        globals: true,
        environment: 'node',
        alias,
        include: ['packages/*/src/**/*.test.ts', 'scripts/**/*.test.ts', 'src/**/*.test.ts'],
    },
});
