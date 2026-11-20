# military-symbols

MIL-STD-2525C, 2525D and 2525E (and APP-6) single-point military symbols.

| Package | What |
|---|---|
| [`@zaes/sidc`](packages/sidc) | Read, validate and write symbol identification codes, and the 2525E catalog (`@zaes/sidc/catalog`). No dependencies. |
| [`@zaes/military-symbols`](packages/military-symbols) | The symbols as SVG: frames, icons, modifiers and amplifiers. On a map: `/openlayers`, `/maplibre` and `/editor`. |

```ts
import {renderSymbol} from '@zaes/military-symbols';

const {svg, anchor} = renderSymbol('150310000012110000000000000000', {size: 60, amplifiers: {T: '1-66'}});
```

```bash
npm install
npm run check   # typecheck, lint, tests, import boundaries, build
npm start       # the sample page on http://localhost:3300
```

MIT licensed; the symbol drawings carry their own notice (`THIRD-PARTY-NOTICES`).
