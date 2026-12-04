#!/usr/bin/env node
/**
 * Builds the published packages into packages/<pkg>/dist/{esm,cjs,types}, in dependency order:
 *
 *   @zaes/sidc              packages/sidc/dist/              (no dependencies at all)
 *   @zaes/military-symbols  packages/military-symbols/dist/  (imports @zaes/sidc)
 *
 * Then it asserts what a passing build cannot show by itself:
 *
 * 1. Each built file imports only what its package allows (the same rules as check:layering, on
 *    the output): @zaes/sidc imports nothing; @zaes/military-symbols' root imports only @zaes/sidc
 *    and no map library.
 * 2. Nothing published reads `process`, `document` or `window` at module load: every ESM entry is
 *    imported in a child Node with `process` deleted.
 * 3. Both module formats load, and every entry has declarations.
 *
 */
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const tsc = path.join(root, 'node_modules', 'typescript', 'bin', 'tsc');

const isOl = (s) => s === 'ol' || s.startsWith('ol/');
/** Map libraries no built file imports at run time; OpenLayers is allowed where an entry says so. */
const isMapLibrary = (s) => /^(maplibre-gl|cesium|@cesium)(\/|$)/.test(s);
const ENGINE = '@zaes/symbology-engine';
const SIDC = (s) => s === '@zaes/sidc' || s === '@zaes/sidc/catalog';

/** Each package, in build order, its entries (subpaths of dist/<format>/), and what a built file may import. */
const PACKAGES = [
    {dir: 'sidc', entries: {'': () => false, catalog: (s) => s === '@zaes/sidc', '2525c': () => false, cot: () => false}},
    {
        dir: 'military-symbols',
        // The root draws SVG on its own; the map family and its renderers and editor sit on the engine.
        entries: {
            '': (s) => SIDC(s),
            map: (s) => SIDC(s) || s === ENGINE,
            openlayers: (s) => SIDC(s) || s === ENGINE || s === `${ENGINE}/openlayers` || isOl(s),
            maplibre: (s) => SIDC(s) || s === ENGINE || s === `${ENGINE}/maplibre`,
            editor: (s) => SIDC(s) || s === ENGINE || s === '@zaes/symbology-editor',
            // 2525D's drawings and 2525C's letter codes: opt-in, so a 2525E host carries neither.
            '2525d': () => false,
            '2525c': (s) => s === '@zaes/sidc/2525c',
            '2525b': () => false,
            app6b: () => false,
            // Leaflet is passed in (types only); ArcGIS is autocast from plain objects: neither is imported.
            leaflet: (s) => SIDC(s) || s === ENGINE,
            arcgis: (s) => SIDC(s) || s === ENGINE,
            picker: (s) => SIDC(s),
        },
    },
];

const fail = (msg) => {
    console.error(`\nBUILD ASSERTION FAILED: ${msg}`);
    process.exit(1);
};
const files = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, {recursive: true}).filter((f) => f.endsWith('.js')).map((f) => path.join(dir, f)) : []);
// Comments are stripped first: a usage example in a doc comment is not an import.
const code = (file) => fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const importsOf = (file) => [...code(file).matchAll(/(?:from\s+|require\(\s*|import\(\s*)['"]([^'"]+)['"]/g)].map((m) => m[1]);
const fileUrl = (p) => 'file:///' + p.replace(/\\/g, '/').replace(/^\//, '');

for (const pkg of PACKAGES) {
    const cwd = path.join(root, 'packages', pkg.dir);
    const dist = path.join(cwd, 'dist');
    const name = JSON.parse(fs.readFileSync(path.join(cwd, 'package.json'), 'utf8')).name;
    const run = (...args) => execFileSync(process.execPath, [tsc, ...args], {cwd, stdio: 'inherit'});
    console.log(`\n${name}`);
    fs.rmSync(dist, {recursive: true, force: true});

    console.log('  ES modules');
    run('-p', 'tsconfig.lib.json', '--module', 'esnext', '--moduleResolution', 'bundler', '--outDir', 'dist/esm', '--declaration', 'false');
    fs.writeFileSync(path.join(dist, 'esm', 'package.json'), JSON.stringify({type: 'module'}, null, 2) + '\n');
    console.log('  CommonJS and declarations');
    run('-p', 'tsconfig.lib.json', '--module', 'commonjs', '--moduleResolution', 'node10', '--outDir', 'dist/cjs', '--declarationDir', 'dist/types');

    // 1. Imports, per entry. The root entry's files are those outside the sub-entry folders.
    const subEntries = Object.keys(pkg.entries).filter(Boolean);
    for (const format of ['esm', 'cjs']) {
        for (const [entry, allowed] of Object.entries(pkg.entries)) {
            const dir = path.join(dist, format, entry);
            const list = files(dir).filter((f) => entry || !subEntries.some((s) => path.relative(dir, f).startsWith(s + path.sep)));
            if (list.length === 0) fail(`${name}: dist/${format}/${entry} is empty`);
            for (const f of list) {
                for (const spec of importsOf(f)) {
                    if (spec.startsWith('.') || spec === 'tslib') continue;
                    if (isMapLibrary(spec) || !allowed(spec)) fail(`${path.relative(root, f)} imports ${spec}, which its package may not`);
                }
            }
        }
    }
    console.log('  ok  each entry imports only what its package allows');

    // 2. Every ESM entry imports with no process, document or window.
    const urls = Object.keys(pkg.entries).map((e) => fileUrl(path.join(dist, 'esm', e, 'index.js')));
    const probe = `
        delete globalThis.process;
        const results = [];
        for (const url of ${JSON.stringify(urls)}) {
            try { await import(url); results.push('ok'); } catch (e) { results.push(url + ': ' + (e && e.message)); }
        }
        console.log(JSON.stringify(results));
    `;
    const out = execFileSync(process.execPath, ['--input-type=module', '-e', probe], {cwd, encoding: 'utf8'}).trim().split('\n').pop();
    for (const r of JSON.parse(out)) if (r !== 'ok') fail(`importing ${r} with no process/document/window — something reads a global at module load`);
    console.log('  ok  every ESM entry imports with no process, document or window');

    // 3. CommonJS loads, and declarations exist.
    const cjs = execFileSync(process.execPath, ['-e', `console.log(Object.keys(require('./dist/cjs/index.js')).length)`], {cwd, encoding: 'utf8'}).trim();
    if (!(Number(cjs) > 0)) fail(`${name}: the CommonJS entry exported ${cjs} names`);
    for (const entry of Object.keys(pkg.entries)) if (!fs.existsSync(path.join(dist, 'types', entry, 'index.d.ts'))) fail(`${name}: dist/types/${entry}/index.d.ts is missing`);
    console.log(`  ok  CommonJS loads (${cjs} exports) and every entry has declarations`);
}
console.log(`\nBuilt ${PACKAGES.length} packages.`);
