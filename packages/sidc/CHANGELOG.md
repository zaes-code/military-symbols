# Changelog

All notable changes to `@zaes/sidc`.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this
project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html). Dates are
the npm publish dates — when a version actually became installable.

> **Version 0.1.0 was reconstructed from the commit history after the fact.** This file was
> added afterwards, so its entry summarizes what the release contained.

---

## [Unreleased]

### Changed

- **The npm page links to the source, the documentation and the issue tracker** (`repository`, `homepage`, `bugs`).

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
