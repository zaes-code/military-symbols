# @zaes/military-symbols

MIL-STD-2525E, 2525D, 2525C and 2525B, and APP-6, single-point military symbols, drawn from the
standards: frames, icons, sector modifiers and amplifiers for every symbol set, including the
point control measures.

![Friendly and hostile mechanized infantry battalions with their amplifiers, and three support companies at one location in their bracket](https://www.zaes.com/img/military-symbols/military-symbols-board.svg)

**[Documentation](https://www.zaes.com/docs/military-symbols/)** · **[Live demo](https://www.zaes.com/docs/military-symbols/demo/)** · [Changelog](CHANGELOG.md)

```bash
npm install @zaes/military-symbols
```

```ts
import {renderSymbol} from '@zaes/military-symbols';

const {svg, anchor, problems} = renderSymbol('130310000012110000000000000000', {size: 40});
```

2525E codes draw out of the box. The other standards are separate entries, loaded once:

```ts
import {use2525C} from '@zaes/military-symbols/2525c'; // also loads 2525D

use2525C();
renderSymbol('SFGPUCI----E---');
```

The root draws SVG, a canvas or a data URL with no map library. Map entries place symbols on
OpenLayers, MapLibre, Leaflet and ArcGIS; `/picker` is a symbol picker. Reading and writing codes
is [`@zaes/sidc`](https://www.npmjs.com/package/@zaes/sidc).

MIT licensed; the drawings derive from Apache-2.0 work (see THIRD-PARTY-NOTICES).
