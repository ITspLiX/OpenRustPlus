# Surveyed callouts and sunset command — 17 November 2026

Train Yard's reference image is an oblique illustration, not an orthographic map. Its pixels cannot be mapped into world coordinates by applying a rectangle centered on the monument. The reference remains useful for nickname/building identification, while every registered point uses the original scene Transform hierarchy and GameManifest prefab identity.

## Source registrations

- Train Yard (`trainyard_1.prefab`, ID 4273840478, scene 6): 11 registered points. Newly registered objects include the main industrial building, refinery-room building, front two yellow gantries and rear yellow gantry. Existing unloading, generator-room and switch-tower labels now use clearer names without changing their source-based calibration keys. The main building is not described as a current red-card spawn based on the old guide; actual card requirements/loot state are separate data.
- Power Plant (`powerplant_1.prefab`, ID 158704173, scene 5): train tunnel entrance and two generators added, seven points total.
- Water Treatment (`water_treatment_plant_1.prefab`, ID 3422899798, scene 7): train tunnel entrance, generator, four intact sewage tanks and three broken tanks added, twelve points total.
- Non-Launch catalogue: 78 physical points in 14 entries. Launch Site remains 20 original anchors out of 26 displayed labels; this update does not resolve its six remaining nickname/open-area registrations.

Selected object IDs, coordinates and source-export hashes are recorded in `public/trainyard-anchor-provenance.json` and `public/utility-monument-anchor-provenance.json`. Generation scripts validate object names, root paths, scene indices and finite coordinates before changing the catalogue. Original game assets and full reference images stay outside the release. `build-original-anchor-data.mjs` now preserves later surveyed points and additional registered monuments during rebuilding; this was exercised against the full current catalogue.

Reference used for nickname identification: https://eip.gg/rust/guides/train-yard-monument/ (published 2022). Its image is not redistributed and its old puzzle descriptions are not treated as proof of current live loot.

## `!time` and `!zeit`

The game-chat response retains the game clock and day/night information, and adds approximate **real minutes** until sunset. It uses `AppTime.dayLengthMinutes`, the sampled clock timestamp and the shared clock/countdown calculation; no assumed default cycle is substituted when the duration is unavailable. Fresh samples advance with real elapsed time. At night the countdown wraps to the next sunset. Minute display rounds upward; unavailable cycle length yields an explicit unavailable countdown rather than a fabricated number.

Tests cover custom cycle lengths, fresh-sample advancement, midnight wrap, missing/invalid data and both command aliases through the actual `rust.sendChat` dispatch path. No test sends a real in-game message. The existing automatic nightfall announcement remains separate.
