# Changelog

All notable changes to `@zaes/military-symbols`.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this
project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html). Dates are
the npm publish dates — when a version actually became installable.

> **Versions 0.1.0 and 0.2.0 were reconstructed from the commit history after the fact.**
> This file was added afterwards, so those entries summarize what each release contained
> rather than being written alongside it.

---

## [Unreleased]

## [0.9.1] — 2026-12-04

Command and Control at its frame's size, and SVG readers that take linear time. Needs `@zaes/symbology-engine` and
`@zaes/symbology-editor` 0.8.2 and `@zaes/sidc` 1.0.0.

### Changed

- **Pins `@zaes/symbology-engine` and `@zaes/symbology-editor` 0.8.2**, whose glyph path reader takes time in step
  with a path's length.

### Fixed

- **Command and Control (10 110000) is drawn at the size of every other land unit.** Its icon is the AA field, so
  it draws nothing, but its empty drawing stretched the symbol's box to the drawing area's corner: the picture came
  out about twice as large as the frame (the frame looked small in a fixed-size thumbnail), and an engagement bar (AO)
  sat far above it.
- **Reading a registered icon's SVG takes linear time.** Four patterns that read attributes, tags and `transform`
  values could take seconds on a long malformed string (a run of name characters with no `=`, or of `scale(`),
  as a host's `registerIcons` drawing or the map's glyph reader might be given. Drawings are unchanged.
- **The symbol picker escapes the symbol set codes** it writes into its list, as it escaped their names.

## [0.9.0] — 2026-12-03

Amplifiers and display options as MIL-STD-2525E's tables give them, sector words lettered alike, the common
modifiers coded 00, faster moves on the maps, and `@zaes/sidc` 1.0. Needs `@zaes/symbology-engine` and
`@zaes/symbology-editor` 0.8.0 and `@zaes/sidc` 1.0.0.

### Added

- **`sectorText`**: `'template'` (default) letters sector 1 and 2 word modifiers alike; `'plate'` draws each word
  where and at the size its plate does.
- The `GraphicField` type is exported with the amplifier layouts.

### Changed

- **Sector 1 and 2 word modifiers are lettered alike**: one size and one baseline per sector, centered, a word
  shrinking only when it is too long for its sector. The medical modifiers (set beside the main icon), the vertical
  sectors of sets 02 and 06, set 25, and words that belong to an icon (RRC, IED, CAMP, FAC, LDR) keep their plates'
  lettering.
- **Graphic sector modifiers drawn against the octagon's edge stay inside the frame**: 6 units clear of the frame
  line, moved inward first and made smaller only where their sector has no room.

- **The npm page links to the source, the documentation and the issue tracker** (`repository`, `homepage`, `bugs`).
- **Moving symbols on the maps cost less.** Each symbol's image key is made once and kept while it only moves,
  the amplifiers measured on the ground are looked for before the symbol's location is projected, and a move does no
  bracket bookkeeping when there are no units at one location. With 30,000 units moving on MapLibre, frame rates
  while moving rose about 12% and the main thread's work per update fell by about a third, the most with
  `@zaes/symbology-engine` 0.8.0, which sends a moved symbol to MapLibre as its position alone.
- **Converting symbols for the maps is faster**: the nesting of an icon's outlines is found once per drawing and
  boxes rule most pairs out. 20 labelled agricultural installations: 1.55 s to 0.09 s; the slowest symbol 77 ms to 27 ms.
  The marks drawn are the same.
- **AA, AO, Q and AJ only where MIL-STD-2525E Table VI and the placement figures put them** (`amplifierFields` and
  `renderSymbol`): AA on land units and installations; the engagement bar on air, space, land unit, sea surface and
  subsurface tracks; the speed leader on air, sea and activities (land units and equipment use the direction of
  movement); no direction of movement on cyberspace. Given elsewhere, they are reported as having no place, as any
  other field is. AH and AI are offered for the symbol sets Table VI gives them, set-25 points included.
- **Amplifier text is written in upper case** (5.3.7, "All text shall be presented in upper case"); `keepTextCase: true`
  writes it as given.
- **Table XIV**: frame off, fill on, icon off draws a dot in the fill's color, not the whole fill; the location dot is
  0.15 of the octagon across (5.3.11).
- **Echelon, mobility and towed array marks on a symbol set Table VI does not give them** are reported (still drawn).
- **Validation follows 5.3.7's own forms**: speeds with decimals and MPS (`18.75 KTS`, `974.5MPS`), flight levels with
  a space and pressure settings (`FL 290`, `QNE`), depths (`-3576FT AMSL`), the short date-time group, AIS for P, and a
  stage alone in the engagement bar (`MBE`). `validateAmplifier` takes `{point: true}` for a point's 7-character T1.
- **The atlas packs about square** and throws past `maxSide` (default 16384, a common GPU texture limit) or when the
  canvas gives no 2D context, where it made a canvas taller than a GPU takes, or returned an empty atlas.
- `MilitaryCollection.replace(id, feature)` replaces a symbol in place, keeping its pairing lines and bracket place.

### Fixed

- **Common sector modifiers coded 00 are drawn**: sector 1's Unmanned Aircraft and sector 2's Airborne (identifiers 1
  and 2, code 00) were skipped without a word, as if Unspecified. Icon enlargement counts them as a shown modifier.
- **Supply class and other full-frame words over a line** (Class I, II, IV, MAT, MULT, CA) keep the plate's gap above
  the line in every frame; Financial Exchange's $ bar runs through the middle of its S; the set-25 mine modifiers'
  dashed lines start and end on a whole dash; Suspicious Activity's question mark sits clear of the friend frame.
- **A pairing line between symbols drawn off the ground** (on 3D leader lines) runs from location to location, where
  the leaders meet the ground; it started a staff's height north of a headquarters' location. On a flat map it still
  runs frame center to frame center (5.3.7.13.4). Needs `@zaes/symbology-engine` 0.8.0.
- **Undo after deleting a unit in a bracket, a bracket or a pairing line's target** brings it back in one step: the
  bracket and links were cut after the change, so the step saved a half-done state and undo never restored the unit.
- **Table XI's "full to capacity" bar** is RGB 0, 168, 255, as the table prints it, not pure blue.
- **H1 is at most 3 characters** (Table VI), not 20.
- **AP1** (target number extension, written `AB1234-01`) and **T2** (controlling headquarters) are amplifier fields.
- **Text that made the SVG malformed** is cleaned: control characters, half a character pair cut at a field's length
  (an emoji at the 30th character of T), and named entities in string options (`font: 'Arial&nbsp;'`).
- **Option values that wrote `NaN`, `Infinity` or `undefined` into the SVG** (`outlineWidth`, `minLineWidth`,
  `textHalo`, a huge `size`, an unknown `colorMode`, `fillOpacity` outside 0-1) are reported and replaced.
- **A non-text amplifier value or a Q that is not a number** is reported, not dropped in silence; blank text takes no row.
- **Saved symbols**: an AK, AH or AI saved as text no longer throws when painted (Leaflet and ArcGIS ground lines
  included); a direction saved as text is read; an array of amplifiers is not read as fields; a feature without
  `properties.military` is refused with a message.
- **The maps refuse 2525C line, area and METOC letter codes**, which placed an invisible, unselectable symbol.
- **A pairing line to a unit in a bracket ends on that unit**, not on the bracket's location, as 2525E 5.3.7.13.4
  draws it. `configureMilitarySymbols({pairingToGroup: 'location'})` ends it at the bracket's location instead.
- **A file with nested brackets, a unit in two brackets or units away from their bracket** opens as the API makes them;
  a pairing line whose target is not in the file loses its link.
- **Host drawings draw alike on the map, the canvas and the SVG**: single-quoted attributes, `px` lengths, numeric
  character references and `skewX`/`skewY` are read by all three.
- The maps' glyph cache drops the least recently drawn glyph, not the oldest; picking and moving cost less (cached
  look keys and code checks; a bracket elsewhere no longer slows every update).

## [0.8.0] — 2026-11-23

Units at one location, amplifier text you can size, box and color, symbols that shrink as the map zooms out, and
label columns that line up on the maps. Needs `@zaes/symbology-engine` and `@zaes/symbology-editor` 0.7.0.

### Added

- **`textScale`**: amplifier text from half to twice the standard size; the columns' rows spread or close with it.
- **`textBackdrop`**: a rounded box behind each block of amplifier text outside the frame (white at 0.85 opacity by
  default, black on a dark background, or a color, opacity and border of your own), for text over a busy map.
- **`textBackdrop` colors per identity**: its `color` and `borderColor` take one color or one per standard identity, as
  `textColor` does; `opacity` is kept within 0-1. Every color given in the options, however deep, is written safely.
- **Leaflet and ArcGIS draw units at one location in their bracket**: the `layer` and `militaryGraphics` helpers
  draw a bracket as one picture of its units (looked up by id in the same features) and not each unit again;
  `icon`, `militaryPictureMarker` and `militaryImage` take a bracket's units. With `stackUnits: false` each unit is
  drawn alone.
- **`stackUnits`** in `configureMilitarySymbols` (default true): `false` draws each unit of a bracket alone at its
  location and no bracket; the groups are kept, so `true` stacks them again.
- **`centerOnAnchor`**: the picture as a square with the anchor at its middle, for hosts that center an image on its
  location and cannot offset it.
- **`renderSymbolGroup(codes, options)`**: units at one location (MIL-STD-2525E 5.3.13, APP-6(E) Figure 1-11), one
  above another in a bracket, with a line from the bracket's middle to the location. A unit may carry amplifiers of
  its own.
- **Units at one location on the maps**: `MilitaryCollection.groupAtLocation(ids)` brackets symbols at the first
  one's location (a symbol named `UNITS_AT_LOCATION` whose `members` are their ids). Each unit stays a symbol of its
  own, picked, edited and saved alone and drawn in its place in the bracket; the bracket is picked by its line.
  Dragging the bracket moves its units; dragging a unit takes it out (a bracket left with one unit goes); removing
  the bracket removes its units, and `ungroup(id)` leaves them. The editor gives a bracket and its units no direction
  or size handle; a selected unit shows its location handle over its center, a reticle (a bullseye), and dragging it
  takes the unit out too, on flat maps and on leader lines (3D: MapLibre and Cesium), where the group stands on one
  line and the bracket is picked by its location's dot.
  Needs `@zaes/symbology-engine` with the painter's `drawnOffset`.
- **`symbolElement(code, options)`** and **`svgElement(svg)`**: a symbol as an `<svg>` element, for pages that place
  elements rather than markup.
### Fixed

- **The maps take `textHaloColor`.** MapLibre, OpenLayers and Cesium drew the text halo in the configured `halo`
  whatever the display options said; a `textHaloColor` given there is now the halo's color on the maps too, as in the
  SVG, Leaflet and ArcGIS (`halo` stays the default).
- **Amplifier columns line up on the maps.** Each line was placed by its estimated center, so the left column's
  right edge and the right column's left edge were ragged by a few pixels (up to 7 px measured); they now meet one
  edge as in the SVG (within the letters' own side bearings). MapLibre, OpenLayers and Cesium alike.
- **`fullSizeScale` shrinks symbols on MapLibre and OpenLayers.** Both draw each symbol as one image, which
  kept its size at every zoom; past the scale it now shrinks as documented (half at four times it, never below
  half), on leader lines too. A scale closer than 1:5,000 is taken as 1:5,000 (the images are painted at about 1:3,780,
  where a closer scale shrank them twice). Needs `@zaes/symbology-engine` with point image `scaleAt`.

## [0.7.0] — 2026-11-20

Dashed leader lines in 3D, and drawings brought closer to the standards' plates.

### Changed

- **Leader lines in 3D are dashed** (`MILITARY_POINT_LEADER` in `/map`, the look `MilitarySymbolsMapLibre`'s
  `pointLeaders: true` draws), and run from the symbol's frame down to its location for every symbol. A symbol
  whose amplifiers or headquarters staff reached the line's length showed only the dot.
- **Requires `@zaes/symbology-engine` and `@zaes/symbology-editor` 0.6.0** (leader dashes; a symbol on a leader
  line, a headquarters' frame included, is picked anywhere it is drawn).

### Fixed

- **2525B installations draw the installation indicator** whatever position 11 holds, as the standard's plates
  draw every installation; it was drawn only with H there.
- **2525D's Commercial family** (20 120300, 120301, 120302, 120306) draws the factory's outline as a line, as
  2525E does, so it is as dark on the map as in the SVG.
- **Chemical Agent** (40 150101) is drawn from its plate: a lighter outline and a smaller C.
- **37 text icons and modifiers are set at their plates' size**: Cyber, Insider, NGO, the set-27 activities
  (Security, Close Protection, Designated Marksman...), the rank modifiers, Theater, Army and Corps, Combat
  Search and Rescue, Fire Direction Center, Dog and others were 8-22% larger than the standard prints them
  (Insider smaller).
- **Set-25 point lettering follows the plates**: regular where the plates set it regular (most points; Pull-Up
  Point, Base Defense Zone and Key Terrain stay bold), and the pins' letters (checkpoints, supply and
  collection points, decontamination points...) at the plates' size and height, where they were about 1.5 times as
  large. Firing Point Standby, Weapons and Normal write FTP above the second word, as the plates do (it was below).
- **APP-6(B)'s unframed symbols drawn as its plates draw them.** Person in water, ditched aircraft, distressed
  vessel, sea minelike, navigational, iceberg and seabed installation have no frame, at the plates' size, in the
  identity's color; they were an empty frame.
- **2525C's environmental report location, dive report location and unexploded ordnance** (S*U*E, S*U*V, S*U*X)
  are drawn at the size and place their plates give them, in the unfilled frame, and no longer report "no 2525C
  drawing".
- **The cyberspace modifier RA** is set without letter-spacing, so the map and the SVG draw it alike.

## [0.6.0] — 2026-11-19

Requires `@zaes/symbology-engine` and `@zaes/symbology-editor` 0.5.0, and `@zaes/sidc` 0.2.0.

### Fixed

- **2525B letter codes follow MIL-STD-2525B Change 2.** Space frames are the air frames, without the black
  top 2525C added; sea mines, the sea mine decoy and the diver are drawn with no frame, filled in the
  identity's color, at the width the standard draws them; the installation indicator is drawn only for a
  code with H in position 11; and a code 2525B does not define (emergency management, most stability
  operations, the codes 2525C added) says so in `problems`.
- **2525C and 2525B symbols drawn as their plates draw them.** Signal, command operations draws the signal's
  diagonal under OPS in every frame (it was missing from all but the unknown frame); the fixed-wing role
  letters are their plates' size and height (they were up to twice as tall), as are the medevac cross, the
  balloons of lighter than air (larger) and MCM (ordinary capitals, not condensed); the ASUW patrol boat's
  arrow is solid; the diver is unframed; the biological, chemical and nuclear release events are filled
  light yellow, with BIO and CML beside them; the pull-up point has its PUP.
- **2525B marks uncertainty with question marks**, as it says (5.3.1.1): a "?" beside the frame of an assumed
  friend or suspect ("X?" for an exercise assumed friend) and centered in a pending frame. 2525C and APP-6(B)
  keep their black and white outline.
- **2525B's unknown battle dimension** is drawn as its Table I draws it: every identity in the unknown frame, filled
  in its own color, with ?, F, N, H, ?F or ?H in it and U beside it. A pending 2525B symbol with an icon shows its
  "?" beside the frame, so it is not taken for unknown.
- **The cyberspace modifier ISP** is one word; its P overlapped the S.
- **Echelon marks of four to six X's are evenly spaced**, one space apart as the standard sets them. They were
  pulled together until the X's touched, and the map drew them apart.
- **Military air's MIL, E and VIP** are their plates' size (they were up to a third taller).
- **2525C and 2525B icons sized and placed as their plates draw them.** About 240 icons the fonts drew 15% or
  more larger or smaller, or visibly off center, are fitted to their plates: the intelligence, SOF and legal
  letters (MI, CI, IW, JIC, PS, SF, CA, JAG...) smaller, the aviation bow-ties and the sea-surface chevrons
  larger, the sea mines where they sit, and others. The boom and drogue tankers set their K under a small B or D,
  and the exercise mines have their X beside the frame.

- **Open frames draw open on the map.** The air, space and subsurface frames, open at one side, drew a
  line across it on OpenLayers and MapLibre.
- **The map draws symbols as the SVG does.** Open frame ends are square (the air, space and subsurface
  frames' ends were rounded), corners are mitered, text keeps its own weight (the map drew all text
  semibold), outlined text keeps its outline (white letters outlined in black, such as the sea and space
  civilian CIV, were invisible), and letters sit at the SVG's height (they sat about 2 px high).
- **2525C, 2525B and APP-6(B) icons draw without hairline seams.** About 530 icons and points are drawn
  from pieces that stop a fraction of a unit short of each other (the UAV's diagonal and wings, ladders,
  the dollar sign's bars). Anti-aliasing let the background through along each gap, and browsers drew the
  UAV's left wing as a ramp of gray at some positions. The gaps are now filled.
- **The Drop Point's middle stem** (25 210400) is drawn once: both halves of the drawing ran down it, so the
  map drew it darker than the outer lines.
- **APP-6(B) air missile labels sit the same distance either side of the missile.** The letters (A A, L A,
  S D...) were one centered text two spaces apart: SVG collapsed the spaces, so they crowded the missile,
  and a wide letter (the A of L A) sat closer to it than a narrow one. Each letter is now placed on its own,
  with the same space between its ink and the missile on both sides. Text also follows SVG's white-space
  rule everywhere: spaces, tabs and line breaks collapse, a no-break space is kept.
- **The map draws the pieces that close a glyph's hairline gaps.** It had judged some of them nested in the
  shapes they overlap and left them out, and a shape drawn in a hole that starts where it overlaps the
  hole's edge (the X of 2525C's hostile and suspect infantry fighting vehicle) is drawn too.
- **All text is sans-serif**, as 2525E 5.3.7 asks: the echelon marks (X to XXXXXX) and US Supply Class II's
  numerals were drawn in a serif face.
- **Planned symbols draw dashed on the map.** A planned frame drawn as one filled shape with a dashed
  outline (the dismounted individual's hexagon, the unknown space frame) drew a solid outline on OpenLayers
  and MapLibre.
- **Planned frames have white gaps.** The dashes of a planned frame lie on a white band (black on a dark
  background), so they read as a broken line on any map rather than notches in the fill. Letter codes too.
- **Dashed and dotted frames are evenly spaced, with a mark on every corner.** Planned (dashed) and
  pending, assumed friend and suspect (dotted) frames in 2525E and 2525D: each side holds a whole number of
  dashes or dots, every corner has a dash bent round it or a dot on it, and no two dots crowd together
  where a side meets a corner. The dashes and dots are drawn as filled shapes, so SVG, canvas, OpenLayers
  and MapLibre draw them alike (a map drew dash ends rounded, and OpenLayers drew a dotted frame's dots
  not at all).
- **Letter codes too.** 2525C, 2525B and APP-6(B) letter codes space their dashes the same way: the
  black and white outline of pending, assumed friend and suspect has a black L on every corner, as 2525C
  Table I draws it, and a planned letter code's dashes are evenly spaced with one on every corner.

## [0.5.0] — 2026-11-16

Requires `@zaes/symbology-engine` and `@zaes/symbology-editor` 0.4.1, and `@zaes/sidc` 0.2.0.

### Added

- **APP-6(E) entities.** The 53 icons APP-6(E) adds to MIL-STD-2525E's (set 64's agents, applications,
  threats, data and end points; Police, NGO and GO dismounted individuals; Security Operations Centre and
  Criminal; NATO supply classes II and V; Military Armoury and Base; and others) are drawn for an APP-6(E)
  code (versions 14 and 16), with APP-6(E)'s own drawings; they drew an empty frame. 2525D and APP-6(D)
  codes (versions 10-12) draw the 13 of them 2525D defines too (among them 20 111901, 111902, 120801, 120802
  and 60 120100, APT, which they drew before); any other code naming one draws the invalid symbol, whether or
  not 2525D's drawings are loaded. The text
  icons whose APP-6(E) plates set the text bold (SAT, DRUG, RAID, NET, NATO Supply Class II, DPRE, TNG, RES)
  are drawn bold; the source drawings wrote them in regular weight. NATO Supply Class II takes Class I's size and
  baseline in each frame family (its plate draws I, II and IV at one height); the friend II was about 65% of it.
- **Leadership amplifier (MIL-STD-2525E 5.3.9).** Amplifying descriptor 71 draws the inverted "V" over a
  dismounted individual's frame, in every frame family, as Figure 28 shows; on any other frame it is reported
  and not drawn.
- **Headquarters, task force and feint/dummy on more frames.** Dismounted individuals take the feint/dummy
  amplifier, activities and cyberspace the headquarters staff and the task force, as MIL-STD-2525E Table VI
  (and Table K-II) give them; a mark the table does not give a frame is reported and not drawn.
- **2525D echelons.** 2525D codes draw Company for the unknown frame family and Command for the hostile, as
  2525D Table D-III gives every identity; 2525E codes already did. APP-6(D)(2) codes (version 12), which draw
  with 2525D's drawings, gain them too: APP-6(E) Table A-8 likewise gives Company (15) and Command (26) with no
  identity excepted.
- **`darkBackground` display option (MIL-STD-2525E 5.5 b).** Draws a filled symbol for a dark background:
  the frame, icon, modifiers and amplifiers white where they are black on a light one, the dots of a dotted
  frame (pending, assumed friend, suspect, Joker) white over black, and a text halo black by default. Off by
  default; monochrome and unfilled symbols are unchanged.
- **Invalid symbol (MIL-STD-2525E 5.3.5).** A code that cannot be read or translated (a malformed code, a
  symbol set or entity the standard does not define, a letter code with no translation or with its entry not
  loaded) now draws the standard's invalid symbol, an inverted question mark in a yellow clover frame
  (Figure 12), where an empty 0 x 0 SVG was returned. `problems` still says what was wrong, and the new
  `RenderedSymbol.invalid` is `true`. The symbol atlas, `symbolBitmap` and `symbolImageProvider` still leave
  such codes out, and the map family does not accept them.

### Fixed

- **Joker and Faker space and air frames (MIL-STD-2525E).** A 2525E code (version 13 or 15) draws them in
  the house shape MIL-STD-2525E Change 1 Table II gives (the Joker dotted orange, the Faker solid red, space
  with its black cap), with the headquarters, task force, dummy and echelon marks placed for the house;
  they were drawn as the friend dome. 2525D codes keep the dome 2525D Table II draws; APP-6 codes keep it
  too, as APP-6(E) has no exercise frames of its own and refers them to the MIL-STD-2525 base document
  (Annex A, Table A-2).
- **Unknown dimension.** Symbol set 00 (unknown dimension) now draws the "?" icon inside its frame, as
  MIL-STD-2525E Tables I and II and 2525D Table I draw it, in the icon color and hidden with the icon; the
  frame was drawn empty.
- **Pending, assumed friend and suspect letter codes.** MIL-STD-2525C and APP-6(B) letter codes of these
  identities (and exercise pending and exercise assumed friend) are now framed by an outline of alternating
  black and white dashes in every dimension when present, as 2525C Tables I and II and APP-6(B) Figure 2 draw
  them, where a solid outline was drawn. Planned status keeps the dashed outline. 2525B letter codes and
  numeric codes are unchanged.
- **Echelon inside the task force amplifier.** With a task force (position 8 = 4-7) and an echelon, the
  echelon now sits inside the bracket, the bracket grown to hold it (wider for Corps and above, taller for
  the bars and Command), its legs still meeting the frame, as MIL-STD-2525E Figure 13 and Figure E-3 (one
  B/D field) place them; the echelon crossed the bracket's top line. A feint/dummy amplifier is lifted
  clear of a grown bracket.
- **Joker and Faker exercise symbols.** Their headquarters staff, task force and dummy marks, echelon,
  mobility and full-frame icons are now drawn for the friend-shaped frames MIL-STD-2525E Table II gives
  them, not for the hostile diamond (an echelon floated above a Faker unit's rectangle). Their cyberspace
  frames are the rectangle with its corner mark, as Table II draws them, not the diamond.
- **Exercise and simulation frames the drawings lack** (the simulation assumed friend installation, the
  exercise pending cyberspace frame) are drawn as the reality frame with their letter, with a problem
  saying so, where nothing was drawn.
- **Mine warfare symbols (set 36).** A MEDAL icon is now framed by the unfilled frame in its identity's
  color, as MIL-STD-2525E H.7.2 (and 2525D, APP-6(E)) require; the black alternative icon keeps the filled
  frame. Mine warfare symbols take no amplifiers (5.3.7, H.7.1): text fields, headquarters/task
  force/dummy and the amplifying descriptor are not drawn and `problems` says so, and `amplifierFields`
  offers none.
- **Suspect colors by edition.** Suspect (and Joker) takes its own orange only in MIL-STD-2525E codes
  (versions 13 and 15). 2525D and APP-6(D) codes, APP-6(E) codes (versions 14 and 16) and 2525C, 2525B and
  APP-6(B) letter codes draw it in the hostile red of their own color tables, filled or unfilled.
- **X (altitude/depth)** takes up to 16 characters, as 2525E Table VI gives it; it was cut at 14 (2525D's).
- **Translucent fills in a Table XV color.** A `fillColor` equal to one of the light fills (`#FF8080`,
  `#FFFF80`, `#AAFFAA`, `#FFE599`, `#FFFF00`) with a `fillOpacity` below 1 wrote `fill-opacity` twice on
  the frame of other identities, an SVG no reader accepts (an `<img>` drew nothing). It is written once.
- **Frame marks in a frame color.** The space frame's cap, the cyberspace corner, the activity corners and
  the installation bar stayed black in monochrome, unfilled (Table XVI) and `frameColor` display; they take
  the frame's color now. Four frames whose building-block fill is another light blue or yellow (among them
  the planned friend dismounted individual) kept that fill in every display; it is replaced like the others.
- **Signals intelligence frames in 2525D and APP-6(E) codes.** Sets 50-54 take the frame of their
  dimension (space, air, land equipment, sea surface, subsurface) when drawn with 2525E's drawings; 51-54
  drew no frame, and 50 the land equipment frame, which is 2525E's single set 50.
- **APP-6(E) cyberspace non-unit symbols (set 64)** take the land equipment frame for every standard
  identity, with the land equipment amplifier placement, as APP-6(E) 9.2.3, Table 9-2 and Figure 9-3 give
  them; they drew the cyberspace unit frame of set 60 (the rectangle with its corner mark).
- **Two echelons that drew nothing.** Company/Battery/Troop on a pending or unknown symbol, and Command on a
  suspect or hostile symbol (2525E codes) now draw their echelon amplifier; each said "no drawing for
  amplifying descriptor".
- **Pairing lines on two maps.** A linked pairing line (AK `target`) now ends on a symbol of its own
  collection. Two collections holding the same ids (two maps opening one file) once ended each other's
  lines, and removing a symbol from one cut the other's link.
- **Loading 2525D or letter codes after drawing.** `use2525D()`, `use2525C()`, `use2525B()` and
  `useAPP6B()` called after symbols were drawn now redraw them, on maps too; cached glyphs and images
  kept the earlier drawing until the configuration changed.
- **Translucent fills on maps.** `fillOpacity` (and any `opacity`, `fill-opacity` or `stroke-opacity`
  in a symbol, a host icon or a decorator) now carries onto OpenLayers, MapLibre and the editor, which
  drew those fills solid.
- **2525D codes only 2525D defines** (its signals intelligence sets 51-54) can be placed on a map once
  `use2525D()` is loaded; a saved file holding them dropped them on load.
- **Directions and speed leaders saved as text** (`Q: "45"`, `AJ: {direction: "90", length: "30"}`)
  are read as numbers and drawn; they were kept but never drawn.
- **Font lists with quotes** (`font: '"Segoe UI", sans-serif'`) write valid SVG; colors and other
  strings written into the SVG are made safe the same way.
- **Sizes that are not positive numbers** (`size: 0`, `NaN`, negative) draw at the default size with a
  problem, instead of `width="NaN"`; the same for `lineWeight` and a speed leader of no finite length.
- **Leaflet and ArcGIS labels** take the configured text halo, as OpenLayers and MapLibre draw them.
- **Emergency Medical Operation** (40 131300) sits centered on the octagon, as its plate draws it.
- Map text decodes `&quot;` and `&#39;` as the canvas output does; a child element's `fill-rule` can
  set its parent's back to nonzero; the picker's `destroy()` cancels a search still pending.

### Changed

- **Map caches are bounded.** At most 4,000 glyphs are kept, the oldest dropped first: tracks whose
  direction or text keeps changing no longer grow memory without limit. Symbols that look alike share
  one map image when amplifiers are hidden. Whether a letter code is drawable is remembered rather than
  found by drawing it on every paint.

## [0.4.0] — 2026-11-12

Icon size, and edit handles your way. Requires `@zaes/symbology-engine` and `@zaes/symbology-editor` 0.4.0.

### Added

- **Icon size.** `iconScale` draws main icons at a multiple of their standard size (default 1), within
  the bounding octagon when one or no sector modifiers are shown (5.3.1.2), on every output and on the
  maps (`configureMilitarySymbols({display: {iconScale}})`). `'fit'` makes each as large as fits. A size
  an icon has no room for is reduced, sizes below the standard are refused, and icons drawn to their
  frame keep their size, each reported in `problems`. `enlargeIcons: true` is now the same as
  `iconScale: 'fit'`.
- **Edit handles your way.** `MilitarySymbolsInteraction` takes `chrome` (and `setChrome`): the
  handles' colors, and each kind's shape (circle, square, diamond, or an arrow along the direction),
  size, outline and a center cross, a reticle on the symbol's location. `allowFor(feature, action)`
  hides a handle and refuses its action for the symbols you choose, beside `allow` for all of them.
- **One code's icon size.** A registration's `style.iconScale` sizes that code's icon in place of the
  display option: `registerIcons([{set: '10', entity: '200300', override: true, style: {iconScale: 1.6}}])`.

## [0.3.1] — 2026-11-12

Requires `@zaes/symbology-engine` and `@zaes/symbology-editor` 0.3.1.

### Fixed

- **Complete, sharp text on map symbols.** With the engine's fix, amplifier text and labels in symbols
  drawn on MapLibre and OpenLayers no longer lose letters at a device pixel ratio of 1, and MapLibre
  draws them pixel for pixel on a map that is not tilted.


## [0.3.0] — 2026-11-12

Your own symbology beside the standard's, linked pairing lines, and maps that draw many symbols
quickly, standing still or moving. Requires `@zaes/symbology-engine` and `@zaes/symbology-editor` 0.3.0.

### Added

- **`registerIcons`**: your own icons and sector modifiers, drawn wherever a code names them (SVG,
  canvas, atlas, every map, the picker). A drawing given in its own `viewBox` is fitted where the
  standard puts its own (`fit`: `main`, the 0.4L main sector; `octagon`; `sector1`; `sector2`; or
  `none`). Replacing a drawing the standard has needs `override: true`. Registrations are checked
  when made, all or nothing, with every problem listed, and only elements every output draws alike
  are taken. Each applies to 2525E and 2525D drawings unless `standard` names one.
- **A house style per registered icon** (`style`: `frameColor`, `fillColor`, `fillOpacity`,
  `iconColor`, `textColor`, `lineWeight`): that icon's symbols draw in it everywhere, maps
  included, while standard symbols keep Table XV's colors. Monochrome and unfilled display still
  apply. An entry with `override` and `style` but no `svg` restyles a standard symbol without
  redrawing it.
- **`letterCodes`** in `registerIcons`' options: a registration also reaches the 2525C, 2525B and
  APP-6(B) letter codes that convert to its code.
- **`registerLayout`**: your own placement of Table VI fields around a frame, for frame shapes or
  codes you choose. `amplifierFields` follows it, and a field the layout has no place for is
  reported.
- **`registerDecorator`**: marks drawn on every symbol a decorator accepts, over everything or
  under the frame; the picture grows to hold them, and a decorator that throws is reported in
  `problems` rather than breaking the symbol.
- **Colors per identity**: `frameColor`, `fillColor`, `iconColor` and `textColor` take one color
  per standard identity (`{friend: ..., hostile: ...}`), falling back along Table XV's rows.
- **`RenderedSymbol.extensions`**: the registered icons, layouts and decorators a symbol was drawn
  with. Also `registeredEntities`, `extensionsVersion`, `refreshExtensions`, `onExtensionsChange`,
  and `svgBounds` and `svgIssues` to check a drawing before registering it.
- **`hqStaffLength`**: the headquarters staff as a multiple of 5.3.7.1's one octagon height, from
  0.25 to 3. Any length other than the standard's is reported in `problems`.
- **Linked pairing lines**: a pairing line (AK) takes `target`, another symbol's id in the same
  `MilitaryCollection`. The collection keeps the line on that symbol as either moves, in the same
  undo step, and the maps end it on the target's frame center. A removed target leaves the line
  at its last position; ids a file load renames are followed.
- **`className` on `MilitarySymbolsOpenLayers`**: a second collection on the same map (another overlay
  of symbols) gets a canvas of its own, so it stacks reliably under or over the first.
- **`militaryPointOf` and `militaryImageKey`** from `/map`: the point and picture key the map
  renderers draw a symbol's image with.

### Changed

- **OpenLayers draws each symbol as one image**, drawn once per look and shared by every symbol
  that looks the same, as MapLibre does. With 100,000 symbols the first render goes from about
  20 s to 2 s and memory from about 750 MB to 240 MB. Point symbols draw over lines and areas, and
  their amplifiers measured on the ground (AH, AI, AK) are still drawn as lines under them.
  Symbols drawn as images do not shrink with the map scale (`fullSizeScale`), on OpenLayers as on
  MapLibre.
- **MapLibre is faster with many symbols** (with `@zaes/symbology-engine` 0.3.0): point
  symbols have a source of their own, stack without a sort key and are not redrawn on zoom. With
  30,000 symbols the first render goes from 6.6 s to 1.5 s and panning from 9 to 24 frames a
  second.

- **Moving many symbols is fast.** `MilitaryCollection` indexes its pairing-line links, so a moved
  symbol touches only its own links instead of every symbol. With `@zaes/symbology-engine` 0.3.0 MapLibre
  sends only the symbols that changed and OpenLayers moves them in place: 30,000 symbols moving once a
  second draw at about 46 frames a second on MapLibre, and an update applies in about 20 ms there and
  230 ms on OpenLayers (where one took nearly a minute).

### Fixed

- **Text halos no longer cover the line above.** Every halo is drawn before any text; a later
  line's halo used to paint over the bottom of the line above it (`textHalo`).
- **The engagement bar (AO) check follows 5.3.7.15.3**: a local engagement with no letter, `R` or
  `B`; stages of two or three characters (`CF`, `M<T`); a weapon of one or two letters or the
  number of engagements (`02`). Valid values were reported as wrong.

## [0.2.0] — 2026-11-11

What an editor asks for is drawn, and Table VI checks the values.

### Added

- **`amplifierFields(code)`**: the amplifiers a symbol has a place for, with Table VI's title,
  length, list of values (GENC countries for AS) and format, plus the graphic (Q, AJ) and map
  (AH, AI, AK) ones where they apply: what an editor should offer, and no more.
- **`RenderedSymbol.fields`**: the fields a symbol places, recorded as it is laid out.
- **`AMPLIFIER_SPECS` and `validateAmplifier`**: Table VI's lists (F, J, K, L, AD, AQ, AR),
  formats (date-time group, altitude, speed, IFF mode, engagement bar) and GENC for AS.

### Changed

- **A field a symbol has no place for is reported** ("has no place for T1, W1: not drawn")
  instead of dropped in silence. A value Table VI does not allow is reported and still drawn.
- **Control measure points**: T1 is cut at Table VI's seven characters; Q on a CBRN event draws
  its template's drift arrow.

### Fixed

- **A letter a point symbol draws itself is no longer read as a field** of its template (Harbor
  Entrance's Q, Waypoint's W, the sonobuoys' K and L, and others), so a value is not written over it.

## [0.1.0] — 2026-11-10

The first release: every single-point symbol of MIL-STD-2525C, 2525D and 2525E (and APP-6 B, D
and E), drawn from the standards.

### Added

- **`renderSymbol(sidc, options)`**: a symbol as SVG, with its anchor, octagon, and `problems`
  (everything that could not be drawn as the code asks). Frames, fills, icons, sector modifiers,
  headquarters, task force and dummy marks, echelon and mobility, operational condition (Table X
  slashes or Table XI bars), restricted-target and no-strike marks, and every Table VI text
  amplifier placed by its appendix figure; set-25 control measure points with their Appendix L
  templates.
- **Display options** (Table XIV and more): `frame`, `fill`, `icon`, `modifiers`, `fillOpacity`,
  `colorMode`, `unfilled`, `monochrome`, `frameColor`, `fillColor`, `iconColor`, `lineWeight`,
  `outlineWidth`, `textHalo`, `enlargeIcons` (5.3.1.2), `mineWarfare`, `engagementColor`,
  `minLineWidth`.
- **Older standards, opt in**: `use2525D()` (`/2525d`), `use2525C()` (`/2525c`, the 2525C drawings),
  `use2525B()` (`/2525b`) and `useAPP6B()` (`/app6b`, drawn from APP-6(B)'s own plates).
- **Canvas and images**: `drawSymbol`, `drawRendered`, `symbolCanvas`, `symbolDataUrl`,
  `symbolPngDataUrl`, `symbolImageProvider`; `buildSymbolAtlas`, `deckIconMapping`, `atlasImage`,
  `atlasIconOffset` and `symbolBitmap` for many symbols.
- **Maps**: `/map` (the saved symbol, `MilitaryCollection`, the painter), `/openlayers`,
  `/maplibre` (with 3D leader lines), `/editor`, `/leaflet` and `/arcgis`; amplifiers measured on
  the ground (AH area of uncertainty, AI dead reckoning trailer, AK pairing line) drawn in map
  units.
- **`/picker`**: `createSymbolPicker`, a searchable grid of every symbol.
- **`registerExternalRenderer`**: route codes another library draws (lines and areas, METOC).
