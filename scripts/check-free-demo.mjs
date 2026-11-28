#!/usr/bin/env node
/**
 * Checks a built sample page holds this library alone: `node scripts/check-free-demo.mjs <dir>`, run
 * by `npm run build:demo` on build/site and by both docs builds on their demo/. A build never loads an
 * extra engine (`src/demo/extraTypes.ts`; `vite.config.mts` refuses), so the slot must be the empty
 * one: no Cesium (its code, its renderer, its static files) and no slot entry.
 */
import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve(process.argv[2] ?? 'build/site');
const fail = (msg) => {
    console.error(`\nFREE DEMO CHECK FAILED: ${msg}`);
    process.exit(1);
};
if (!fs.existsSync(dir)) fail(`${dir} is missing: build the sample page first`);
if (fs.existsSync(path.join(dir, 'cesium'))) fail(`${path.join(dir, 'cesium')} is there: Cesium's static files are an extra's`);

/** What only an extra engine brings: its packages, its code, its slot. */
const FORBIDDEN = [
    /symbology-cesium|military-symbols-cesium/i,
    /SymbolCesium|MilitarySymbolsCesium|terrariumTerrain|CESIUM_BASE_URL/,
    /\bCesium\b/,
    /demo-extras\.local|demoExtraEntry|@military-demo\//,
];

const files = fs.readdirSync(dir, {recursive: true}).map(String).filter((f) => /\.(html|js|mjs|css|json|map)$/.test(f));
if (!files.some((f) => f.endsWith('index.html'))) fail(`${dir} has no index.html`);
for (const f of files) {
    const text = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const re of FORBIDDEN) {
        const m = re.exec(text);
        if (m) fail(`${f} has "${m[0]}" (…${text.slice(Math.max(0, m.index - 40), m.index + 40).replace(/\s+/g, ' ')}…)`);
    }
}
console.log(`ok  the built sample is the free library alone (${files.length} files checked in ${path.relative(process.cwd(), dir) || '.'})`);
