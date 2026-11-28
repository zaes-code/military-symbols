/**
 * # Map engines the sample page can borrow from outside this repository
 *
 * The page offers OpenLayers, MapLibre and MapLibre 3D. A separately licensed package can add an
 * engine **on a developer's machine only**: `npm run start:extras` starts Vite in its `extras` mode,
 * which loads the Vite plugins listed in the untracked `demo-extras.local.json`
 * (`{"plugins": ["<path to a Vite plugin>"]}`). Each plugin names its entry module
 * (`demoExtraEntry`), and `@demo/extras` joins every entry's `demoEngines`. Everywhere else,
 * including every build and so the published sample, `@demo/extras` is `extrasNone.ts` and the list
 * is empty; `vite.config.mts` refuses to build in `extras` mode, and `scripts/check-free-demo.mjs`
 * checks every build of the page.
 *
 * Nothing about any particular extra belongs in this repository: its code, markup and styles stay
 * with it. Its demo code reaches this page's modules as `@military-demo/*`.
 */

import type {MilitaryCollection} from '@zaes/military-symbols/map';
import type {EngineHandle, ViewState} from './engines';

export type {EngineHandle, ViewState} from './engines';

/** A map engine the Settings dialog's engine choice offers beside the page's own. */
export interface DemoEngine {
    /** Stored in local storage as the chosen engine, so keep it stable. */
    id: string;
    /** The engine choice's label. */
    label: string;
    /** Load it lazily: the page should not pull an engine in until it is chosen. */
    create(target: HTMLElement, collection: MilitaryCollection, state: ViewState, leaderLines: boolean): Promise<EngineHandle>;
}
