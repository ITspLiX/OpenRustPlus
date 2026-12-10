# Rust+ capability audit — 14 November 2026

Checked against the installed `@liamcottle/rustplus.js` 2.5.0 `rustplus.proto` and the requests in `src/rust.js`.

| Feature | Data available from this protocol | App approach |
|---|---|---|
| Server status | Name, map size, optional seed, wipe time, players/max/queue | Poll `getInfo`, preserve optional values |
| In-game clock | Time, time scale, day length, sunrise, sunset | Interpolate clock between snapshots |
| Map | JPEG, dimensions, ocean margin, monument token and position | Rust+ image fallback; `.map` required for terrain rendering |
| Team | Steam64, nickname, positions, online/alive flags, leader and notes | Team panel; Steam avatars require an external Steam profile source |
| Events | Marker type, ID, position, optional rotation | Cargo/CH-47/patrol positions; interpolate display only |
| Harbor/crate countdowns | No arrival schedule, hack-start timestamp or unlock timestamp | Explicitly estimated: harbor proximity + 10 min, CH-47 rig proximity + 15 min. Neither proves a real unlock time. |
| Shops | Marker name, sell orders, currency, quantities, stock, condition | Shop listing, filtering and position layer |
| Devices | Paired entity payloads and supported control operations | Require pairing and server permissions |
| Team/clan chat | Read/send messages; clan access depends on server | Commands operate on available team/clan channels |
| Cameras | Subscription/input/info/ray responses | Existing Rust+ camera stream, not unrestricted game video |
| General player list / PvP stats | No complete non-team player roster, kill/death history or Rust hours | A2S names and external stats sources must stay separate from Steam64 identity |
| Nodes, bases and building privilege | No real-time node inventory or all-player building list | Farming layer is terrain suitability, not exact live resource positions |
| Deep Sea timers / game sound | No dedicated Deep Sea timestamp or audio stream in this installed schema | No exact timer inferred; opt-in Connect sound matching now reports five cue types as unverified audio observations. No microphone, recording or audio upload. |

The `.map` parser now retains monument prefab positions/yaw. Guide-based callout layouts are reference placements, not surveyed building coordinates; modular Abandoned Military Base layouts and vertically stacked areas need further calibration. They must not be described as exact placements.

Recheck this table when the client/protocol version changes. Optional fields and per-server restrictions remain important even when a message exists in the schema.

## Original Train Yard anchor data

The original `AssetScene-monument.6` was selectively extracted from the installed UnityFS assetscenes bundle with `scripts/inspect-unity-bundle.mjs`. This reads the bundle index and extracts only the selected serialized file, avoiding a full AssetRipper bundle import. AssetRipper's local JSON endpoint then exposed the Transform hierarchy; `scripts/extract-monument-anchors.mjs` composes position, quaternion and scale up to the prefab root.

Confirmed local landmarks in `trainyard_1.prefab`, Unity 6000.3.26x1-2:

| Original object | X | Z | Label |
|---|---:|---:|---|
| water_tower_industrial | -41.375 | -38.75 | WATER TOWER |
| coaling_tower | -8 | 42.755 | COAL UNLOADER |
| power_generator_a | 109.39701 | -46.825012 | POWER GENERATOR |

The map's Train Yard prefab ID is 4273840478. It matches the Rust+ monument marker within 0.001 m on this map. The client uses both identity and position matching (less than 1 m), applies the actual `.map` yaw, and displays these three anchors at close zoom. It does not substitute a neighboring unknown prefab. Saved admin corrections still take priority. Other sublocations remain guide reference placements. Original scene/image/mesh files are kept outside the app release; only the landmark coordinates are included.

Power Plant original local points: intact cooling tower (38.25, -3), collapsed cooling tower (38.25, -73), prefab 158704173. Water Treatment industrial water tower (-4.375, 74.25), prefab 3422899798. Coordinates were composed from original scene Transform hierarchies using extract-monument-anchors.mjs. Added to originalMonumentAnchors; these are additional identified objects, not completion of all callouts. Release 20261114-original-anchors-r5.

## Extended original landmark catalogue

39 physical landmark anchors are now available across 12 prefab types (Train Yard, Power Plant, Water Treatment, both Harbor variants, Military Tunnels, Arctic Research Base, Excavator, Junkyard, Dome surroundings, Satellite Dish and Large Oil Rig). Generated catalogue: public/monument-anchor-data.js. Generation rules select identifiable original objects; they do not assign guide nicknames to unidentified objects. Dome's stacked internal parkour levels and modular Abandoned Military Base locations are not resolved by this flat catalogue. These and the remaining guide-specific rooms still require further source/runtime verification; the catalogue must not be described as complete exact guide parity.

Layers → Callouts is the master switch for Launch Site labels, original landmark anchors, saved corrections and the optional reference layer. It persists in local storage. The reference-layer preference is retained while the master is off, but cannot render labels until the master is enabled again. Browser verification covers this preference across reloads.
