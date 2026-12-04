# @zaes/sidc

Read, validate and write MIL-STD-2525 symbol identification codes: the 15-character letter code of
2525C and the 20- and 30-position numeric codes of 2525D and 2525E (and APP-6 D/E). No
dependencies.

**[Documentation](https://www.zaes.com/docs/military-symbols/)** · **[Live demo](https://www.zaes.com/docs/military-symbols/demo/)** · drawn by
[`@zaes/military-symbols`](https://www.npmjs.com/package/@zaes/military-symbols)

```bash
npm install @zaes/sidc
```

```ts
import {parseSidc} from '@zaes/sidc';

const result = parseSidc('130310000011000000000000000000');
if (result.ok) console.log(result.sidc.standard, result.sidc.symbolSet, result.problems);
```

`@zaes/sidc/catalog` lists every 2525E entity and modifier; `@zaes/sidc/2525c` converts 2525C
letter codes to 2525D codes (`convert2525C`); `@zaes/sidc/cot` gives a code's Cursor on Target type
and the CoT detail that carries the exact code, and reads them back.

## Stability

From 1.0, every export of `@zaes/sidc`, `@zaes/sidc/catalog`, `@zaes/sidc/2525c` and `@zaes/sidc/cot`, and the
types they use, follows semantic versioning:

- Breaking changes come at most twice a year, in a major version announced one minor version ahead. The old way keeps
  working until then, with a deprecation warning.
- New tables, entries, fields and functions come in minor versions, once a month.
- Fixes come in patch versions whenever ready. That includes a value corrected to read as the standard prints it.

The wording of `problems` messages is not part of the API; their `position` is. Only the four entries above are
public: files under `dist/` may move.

MIT licensed; the 2525C crosswalk derives from Apache-2.0 work (see THIRD-PARTY-NOTICES).
