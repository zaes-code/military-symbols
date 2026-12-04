# Changelog

All notable changes to `@zaes/sidc`.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this
project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html). Dates are
the npm publish dates — when a version actually became installable.

> **Version 0.1.0 was reconstructed from the commit history after the fact.** This file was
> added afterwards, so its entry summarizes what the release contained.

---

## [Unreleased]

## [1.0.0] — 2026-12-03

**The first stable release.** From 1.0 the API follows semantic versioning, as the README's Stability section
sets out: breaking changes at most twice a year, announced one minor version ahead, with the old way still working
behind a deprecation warning.

### Added

- **CoT for TAK** (`@zaes/sidc/cot`). `sidcToCotType` gives the Cursor on Target type (`a-f-G-U-C-I`) for a 2525C,
  2525D or 2525E code, with what the type cannot carry (echelon, status, headquarters, a 2525D/E entity 2525C lacks,
  sent as its parent) listed in `problems`; `cotTypeToSidc` and `cotTypeToLetterSidc` go the other way.
  `milsymDetail` writes the `__milicon` (point) or `__milsym` (drawing) element that carries the exact code, which
  clients drawing 2525D or 2525E read; `readMilsymDetail` and `sidcFromCot` read it back, falling back to the type.
  The detail is read in linear time, comments and CDATA are skipped, a detail that names no symbol gives way to the
  type, and one that disagrees with the type is said to.
- **2525D's own tables in the catalog**: `describeSidc` checks a 2525D or APP-6(D) code against 2525D's entities and
  sector modifiers (sets 51-54 included), where 2525E's tables called valid 2525D codes undefined.
- `GRAPHIC_STATUSES` (2525C Table B-I: A, S, P, K) and `EMERGENCY_STATUSES` (Table G-I: A, P).
- `NumericSidc.nationalExtension`: positions 21-30 of a 30-digit version 10 code.

### Changed

- **Common sector modifier 100** (sector 1 Unmanned Aircraft, sector 2 Airborne) is a modifier, not Unspecified;
  `sidcToCotType` names it among what a CoT type cannot carry.
- **The npm page links to the source, the documentation and the issue tracker** (`repository`, `homepage`, `bugs`).
- **A 30-digit version 10 code's positions 21-30 are 2525D's national extension** (2525D A.5.5), kept in
  `nationalExtension` and reported, no longer read as 2525E's sector identifiers, frame shape and country.
  `convert2525C` writes version 11 for a code with a country.
- **Per-standard checks**: a 2525D code's context 3-8 and amplifying descriptor 71 are reported (2525D Tables A-II,
  A-VI); an APP-6(E) code's positions 23-27 are reserved (no frame shape); a country not in GENC is reported; a
  sector modifier identifier with modifier 00 is checked.
- **2525C letter codes**: statuses by coding scheme (a graphic's S and K, an emergency symbol's A and P), positions
  11-12 checked against Tables A-II, B-II and D-I, the country against GENC, and `*` placeholders reported; a
  graphic's S converts to 2525D status 1 and its echelon (Table B-II) to the amplifying descriptor.
- **CoT types**: a planned status is reported as lost; restricted-target and no-strike exercise contexts keep Joker
  and Faker; air missiles are `a-?-A-W`, dismounted individuals `a-?-G`; affiliations `o` and `x` say they read as unknown.
- A value that is not a string is reported (`ok: false`), not thrown on.

## [0.2.0] — 2026-11-16

### Added

- **APP-6(E)'s own entities in the catalog.** The 59 entities APP-6(E) Version 2 defines and MIL-STD-2525E
  Change 1 does not (cyberspace non-unit set 64, civilian dismounted individuals, NATO supply classes II and
  V, Military Armoury and Base, and others) are read for an APP-6(E) code: `getEntity(symbolSet, code,
  standard)` takes the code's standard (`'APP-6E'` for versions 14 and 16), and `describeSidc` passes it.
  Such an entity carries `standard: 'APP-6E'`. For a 2525D or APP-6(D) code (`'2525D'`, `'APP-6D'`) the 13 of
  them MIL-STD-2525D also defines are found too, under 2525D's own names and paths (`APP6E_IN_2525D`): 60 120100
  is Infection › Advanced Persistent Threat (APT), not APP-6(E)'s Criminal, and 2525D spells Armored and Armory. Without the standard, or for any other, the
  catalog is 2525E's as before.

### Fixed

- **APP-6(E) symbol sets.** An APP-6(E) code (versions 14 and 16) may name the signals intelligence sets
  51-54 and the cyberspace non-unit set 64 of APP-6(E) Table A-4; they were reported as undefined.
  `SYMBOL_SETS_APP6E_ONLY` lists 64.

### Changed

- **`formatNumericSidc` refuses a field longer than its positions**, with a `RangeError` naming the
  field. It kept the last digits (`entityCode: '1211000'` wrote `211000`), which is another symbol's code.

## [0.1.0] — 2026-11-10

The first release: read, validate, write and convert MIL-STD-2525 and APP-6 symbol codes.

### Added

- **`parseSidc`**: reads a 2525C/2525B letter code (15 characters, trailing dashes optional) or a
  2525D/2525E numeric code (20 or 30 digits), and reports rather than refuses: a well-formed code
  with a value the tables do not define parses, with the value in `problems`. Versions 15
  (2525E Change 1) and 16 (APP-6(E)(2)) are read as Table A-I gives them.
- **`formatNumericSidc`**: writes a numeric code from its fields.
- **The code tables**: standard identities, contexts, symbol sets, statuses, headquarters, task
  force and dummy, amplifying descriptors, letter-code identities and statuses, each naming the
  standard table it transcribes; `gencCountry` and the GENC country table for positions 28-30.
- **`@zaes/sidc/catalog`**: every 2525E Change 1 entity and sector modifier, with names,
  hierarchy, kind (icon, frame, point, multipoint), Appendix A geometry, draw rule and icon type
  (`getEntity`, `listEntities`, `listSectorModifiers`).
- **`@zaes/sidc/2525c`**: `convert2525C`, letter codes to 2525D codes through the crosswalk, with
  what the conversion could not keep.
