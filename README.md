# Military Symbols

Every single-point military symbol of **MIL-STD-2525E Change 1**, **2525D**, **2525C** and **2525B Change 2**,
and **NATO APP-6(B), (D) and (E)**, drawn from the standards themselves: frames, icons, sector modifiers,
headquarters, task force, echelon and mobility marks, and every amplifier, in SVG, on a canvas or on a map.

![Four symbols with their amplifiers: friendly and hostile mechanized infantry battalions, a friendly fighter and a friendly tank company](media/military-symbols-board.svg)

**[Live sample](https://www.zaes.com/docs/military-symbols/demo/index.html)** ·
**[Documentation](https://www.zaes.com/docs/military-symbols/)** ·
[Product page](https://www.zaes.com/military-symbols)

```bash
npm install @zaes/military-symbols
```

```ts
import {renderSymbol} from '@zaes/military-symbols';

const {svg, anchor, problems} = renderSymbol('130310000012110000000000000000', {
    size: 60,
    amplifiers: {T: '1-66', M: '2-BCT', G: 'M2A3'},
});
```

## One symbol, in each standard

Each standard is drawn with its own frames and icons, not one standard's drawings relabeled. Data coded in
any of them can sit on one map.

![A friendly infantry company drawn in MIL-STD-2525E, 2525D, 2525C, 2525B and APP-6(B)](media/military-symbols-standards.svg)

| Standard | Codes | What is drawn |
|---|---|---|
| MIL-STD-2525E Change 1 | 30-digit numeric (versions 13, 15) | Every single-point symbol: 1,247 icons and point control measures across every symbol set |
| MIL-STD-2525D Change 1 | 20- and 30-digit numeric (versions 10, 11) | 2525D's own drawings, 1,159 symbols |
| APP-6(D), APP-6(E) | Numeric (versions 12, 14, 16) | As 2525D and 2525E, plus the 59 entities APP-6(E) adds |
| MIL-STD-2525C | 15-character letter codes | 1,365 symbols in 2525C's own frames and icons: warfighting, signals intelligence, stability operations, emergency management, point graphics |
| MIL-STD-2525B Change 2 | Letter codes | Every unit code it defines, with its own differences: its space frames, installation indicator and unframed mines |
| NATO APP-6(B) | Letter codes | 697 units and 129 point graphics, traced from its own plates |

The newer standards ship as their own entries, so a host that only needs 2525E carries none of the rest:

```ts
import {renderSymbol} from '@zaes/military-symbols';
import {use2525C} from '@zaes/military-symbols/2525c'; // also loads 2525D
import {use2525B} from '@zaes/military-symbols/2525b';
import {useAPP6B} from '@zaes/military-symbols/app6b';

use2525C();
renderSymbol('SFGPUCI----E---');                              // as 2525C draws it
use2525B();
renderSymbol('SFGPUCI----E---', {letterStandard: '2525B'});
useAPP6B();
renderSymbol('SFGPUCI----E---', {letterStandard: 'APP-6B'});
```

## Complete, as the standard defines it

- **Every amplifier** of Table VI, placed where the standard's placement figures put it for each frame shape;
  the point control measures place theirs where each one's Appendix L template shows them. The direction
  of movement, speed leader, engagement bar and leadership marks are drawn as graphics. The area of
  uncertainty, dead reckoning trailer and pairing line are measured on the ground and drawn in map units.
- **The 256 point control measures** whose Appendix L draw rule takes one anchor at screen size, each anchored
  where its template points.
- **Every display option** of Table XIV: frame, fill and icon on or off, monochrome, unfilled, the
  mine warfare alternatives, a dark background.
- **Bad data is visible.** A value the standard does not define is drawn as far as it can be and listed in
  `problems`. A code that cannot be read draws the standard's invalid symbol.

## Checked against the standard's plates

Every drawing traces to the standard: either its own plate, or the standard's published SVG building
blocks checked against the plate. The checks:

- **Every 2525E icon is scored against its plate** (972, median match 1.00), and its placement is measured on
  the plate's octagon.
- **Every point control measure's anchor** is checked against its template.
- **Every 2525D, 2525C and APP-6(B) symbol** is put beside its plate.
- **The map draws what the SVG draws.** 141,040 codes across all five standards were compared pixel by pixel
  between the SVG and the map's drawing; none differs by more than 2%.

The library makes no claim of government certification or independent conformance validation. Programs should
do the review their mission requires.

## Packages

| Package | What it provides |
|---|---|
| [`@zaes/military-symbols`](packages/military-symbols) | Symbols as SVG, a canvas, a data URL or a symbol atlas, with no map library. `/openlayers`, `/maplibre` (3D included), `/leaflet` and `/arcgis` place them on maps; `/editor` places, moves, sizes and rotates them, saved as GeoJSON; `/picker` is a searchable symbol picker. |
| [`@zaes/sidc`](packages/sidc) | Read, validate, write and convert symbol identification codes (2525B to 2525E, APP-6), and the 2525E catalog. No dependencies. |

Lines and areas, and the weather and ocean graphics, are separate libraries.

## Development

```bash
npm install
npm run check   # typecheck, lint, tests, import boundaries, build
npm start       # the sample page on http://localhost:3300
```

## License

MIT. The symbol drawings are derived from Apache-2.0 licensed work. Its license and attribution are kept in
each package's `THIRD-PARTY-NOTICES`, as that license requires.
