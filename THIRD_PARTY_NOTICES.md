# Drittanbieter-Hinweise

## rust-map-parser (MIT)
Die Datei `src/data/spawn-rules.json` (Spawn-Filterregeln für Ressourcen-Heatmaps) sowie der Auswertungsalgorithmus in `src/mapfile.js` sind aus dem Projekt *rust-map-parser* (https://pypi.org/project/rust-map-parser/) abgeleitet.

```
MIT License

Copyright (c) 2026 rust-map-parser contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Item-Liste
`src/data/items.json` stammt aus der Community-Liste https://github.com/OrangeWulf/Rust-Docs (Items.md). Item-Icons werden zur Laufzeit von rustlabs.com geladen und lokal zwischengespeichert. Rust und alle Spielinhalte gehören Facepunch Studios.

## rustplus.js (MIT)
https://github.com/liamcottle/rustplus.js

## RustMaps
Der optionale automatische Karten-Abruf nutzt die API von https://rustmaps.com mit deinem eigenen API-Key. RustMaps ist nicht mit diesem Projekt verbunden; es gelten die Bedingungen von RustMaps.

## Roboto Condensed (SIL Open Font License 1.1)
The bundled map-label font is Roboto Condensed, copyright 2011 The Roboto Project Authors. Its license is included at `public/assets/ROBOTO-CONDENSED-LICENSE.txt`.

## Permanent Marker (Apache License 2.0)
Monument names use Permanent Marker, copyright © 2010 Font Diner, Inc., from the Google Fonts project. Its license is included at `public/assets/PERMANENT-MARKER-LICENSE.txt`.

## Launch Site callout reference
`public/assets/launch-site-callouts.png` was supplied by the project owner as the Launch Site callout reference image.

## Genetics OCR
The optional browser-only Genetics scanner uses Tesseract.js 7.0.0 (Apache-2.0), Tesseract.js-core (Apache-2.0), and @tesseract.js-data/eng 1.0.0 (MIT package metadata; English training data from the Tesseract project). Sources: https://github.com/naptha/tesseract.js and https://github.com/naptha/tessdata. Bundled runtime notices and the Apache license are in public/vendor/genetics-ocr. No RustBreeder source code or artwork is bundled.

## Conveyor item/container data
Rust item IDs, shortnames, categories, stack sizes and container facts were cross-checked with the public game-data snapshot and container reference at https://github.com/tostesdaniel/rust-conveyor-filters (game item manifest 8063586454717275495). Only factual item fields are included in src/data/conveyor-items.json; no reference application code, UI assets or descriptive texts are bundled. The seven native filter templates were supplied by the project owner in B:/ORP/filters.

## Rust item artwork
The Conveyor inventory tiles use actual Rust item artwork (Facepunch Studios), obtained from the RustClash Wiki item-image collection. The 83 icons needed by the project-owner templates are stored in public/assets/items with source URLs and SHA-256 hashes in manifest.json. Additional icons are cached server-side from RustClash Wiki, with RustHelp as fallback. These are item pictures, not extracted map-marker sprites.

## Original Rust map sprites
The five PNGs in public/assets/map-icons are original Facepunch Studios artwork exported from the owner's installed Rust game (Unity 6000.3.26x1-2). They are the exact sprites referenced by the CH-47, Patrol Helicopter, Cargo Ship and Hackable Crate UI prefabs, including the shared helicopter blades. manifest.json records original sprite/texture IDs, resource offsets, dimensions and output hashes. They are proprietary game artwork, not artwork licensed under this project's MIT license. No game bundles, models or executable code are distributed here.

## Original artwork update
The item catalogue now bundles 1058 original game images exported from the owner's installed ItemDefinition.iconSprite references. This supersedes the RustClash-sourced template-only set above. Sprite/texture IDs, Unity version and PNG hashes are recorded in public/assets/items/manifest.json. Facepunch Studios retains ownership of this proprietary game artwork. No game assemblies or complete asset bundles are shipped.

## Sound matching
Connect's optional local monitor uses NAudio Core/Wasapi 2.2.1, copyright Mark Heath, MIT license. NAUDIO-LICENSE.txt is included in the Connect ZIP. Numeric audio templates were derived from Facepunch's installed event AudioClips; no game audio recordings or compressed sound resources are distributed.
