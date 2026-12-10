# Industrial Conveyor native JSON — 14 November 2026

The standalone Conveyor page now imports/exports the native Rust array format, not an ORP wrapper. Fields retained per rule:
TargetCategory, MaxAmountInOutput, BufferAmount, MinAmountInInput, IsBlueprint, TargetItemName.

All seven supplied files are included in public/conveyor-presets, with original bytes and SHA-256 manifest:
boom.json (11), Clothes.json (17), comp filter.txt (18), comps.json (18), Construction + deployables + electrical.json (3), guns.json (30), Metal Combat Kit.json (13).
110 source rules total, including the two separately named component lists. No source file is rewritten. Each preset is regression-tested for exact data round-trip and for team API persistence.

Features:
- Up to 30 item/category rows. The five-item limit applies only to library search, not game filter rows.
- Independent Max/Buffer/Min controls; blueprint flag; numeric game categories including category 0 and Electrical 16.
- Signed item IDs accepted. Updated catalogue of 1058 insertable game items. Valid unknown shortnames are preserved.
- Templates, local per-user favorites, collection paths, category and item search, usage sorting.
- Native copy/download and JSON/TXT/paste import. Separate ORP v2 backups retain metadata; v1 backups remain readable.
- 26 output container choices including a custom container. Slot-group and stack-size capacity advice, with unsupported-item and unlimited/category warnings.
- Explicit vanilla keep-lit Max action for small/large/electric furnaces and refinery. It changes only matching fuel/ore Max values and retains Buffer/Min.
- Team save/edit/delete permissions remain enforced. Built-in templates are immutable and become editable team copies via Use template.

Limits: capacity/keep-lit advice uses vanilla facts, not live server container inspection or modded stack settings. No Rust+ API conveyor configuration write is implied. JSON format/data/API round-trips are tested; a real in-game paste was not performed by the agent. Favorites are browser-local; the team's saved configurations are server-side.

Reference behaviors: https://rustconveyorfilters.com/filters and its public repository. Implementation is independent; this is not a copied Next.js application or a mirror of its public user directory.

Design release r15: shared standalone-tool navigation and theme selector; industrial inventory-tile library and two-column editor. All 83 unique template items have locally bundled real game artwork. Image hashes/PNG headers and seed coverage are tested; the browser checks actual image loading, theme persistence and 390 px mobile panel bounds.

## Original-artwork completion, release r20
All 1058 catalogue item pictures are now exported directly from the installed game's ItemDefinition.iconSprite references, not fetched from a wiki. Each source Sprite/Texture path ID and output hash is recorded in public/assets/items/manifest.json. The five original map sprite layers were released in r18. Full Rust bundles are never part of the release.
