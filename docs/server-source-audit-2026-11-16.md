# Dedicated server source audit — 16 November 2026

Source: current Rust Dedicated Server managed assemblies obtained anonymously through Steam app 258550 using SteamRE DepotDownloader 3.4.0. Only Managed DLLs were requested. Game assemblies and disassembly output stay outside the application/release; this document records observed behavior rather than redistributing that code.

Steam manifests downloaded: depot 258551 / 754785054187022296 and depot 258554 / 8417394343345843224. `Assembly-CSharp.dll` SHA-256: `6bd5748d015a0fea49f920b81ff6594036096a2a36f6a8f902e26fc18ff5039e`.

## Plant inheritance

Observed in `GrowableGenetics.CrossBreed` and `GetDominantGeneWeighting`:

- Candidate plants are planter children at Euclidean distance no greater than 1.5 metres from the center.
- Only living server entities with the same planter and prefab ID contribute. The center itself is excluded.
- Each of the six slots is evaluated independently, but all slots use the same candidate enumeration order.
- Each donor adds its configured crossbreeding weight to the running total for its gene type, using single-precision arithmetic.
- The dominant gene changes only when the newly accumulated total is strictly larger than the current running maximum. A final tie therefore retains the gene that reached that maximum first; no random choice occurs in these methods.
- The center gene changes only if the dominant donor total strictly exceeds the center gene's configured weight.

The numeric profile has now also been traced through the installed original client assets: all fourteen plant entity prefabs point through their individual `PlantProperties` to the same `generic.genes` object. Its `CrossBreedingWeight` array, indexed by the server's `GrowableGenetics.GeneType` enum (Empty/X, WaterRequirement/W, GrowthSpeed/G, Yield/Y, Hardiness/H), contains Float32 weights 1, 1, 0.6000000238418579, 0.6000000238418579, 0.6000000238418579. This verifies the readable 1/0.6 profile independently of community calculators. Source object `-5415070584644136058` in `CAB-e2446ae3835fd7310524e3e713bd9b72`, raw-object SHA-256 `8e4c991e4c4ebdbce798955326990925122861ae94818e24df79bb756383a343`. The compact facts and exact Int64 reference IDs are recorded in `public/plant-gene-profile.js`; regenerate with `scripts/build-plant-gene-profile.mjs` from the targeted local exports. No full plant assets or server assemblies are redistributed.

The fourteen crops are Hemp, Wheat, Sunflower, Rose, Orchid, Corn, Pumpkin, Potato, Red/Blue/Green/White/Yellow/Black Berry. Each has its own prefab ID; sharing weights does not permit crossbreeding different crops. The UI now includes the previously omitted Black Berry. Unsupported crop types cannot silently receive a guessed inheritance profile. Neighbor growth stage is not checked by the audited dominance method. The timing of the center's crossbreeding transition is separate from this calculation.

ORP now uses Float32 accumulation, evaluates whole donor orders for optional tied layouts, and removes independent per-slot random combinations. In particular, all-G and all-Y donors cannot create a mixed six-slot genotype through ties. Order-dependent recipes have `chance: null`, not a fabricated percentage. Conditional prerequisite clones keep descendant recipes conditional. The practical default excludes these recipes.

The displayed donor order is an evaluated server enumeration order, **not proof that planting in that order survives every reload/reparenting path**. No guaranteed planting-order trick or exact RustBreeder internal parity is claimed. The search remains bounded to 24 inputs, up to eight donors and two million evaluated layouts/orders per search partition.

## Deep Sea

Observed in `CompanionServer.Handlers.Map.Execute`, `RenderToCache` and `MapImageRenderer.Render`:

- Rust+ serves a cached world-map image built from `TerrainTexturing.Instance` and the world's terrain height/splat/topology maps. Its ocean margin is 500.
- `AppMap.background` is constructed from the offshore RGB color as `#RRGGBB`. It is not another image URL or Deep Sea tile source. ORP now retains and validates that color for the Rust+ ocean extension.
- The handler has no player-area selector or separate Deep Sea image branch.

Observed in `DeepSeaManager.GenerateContentAsync`, `GetRandomPosInBounds` and `DeepSeaIsland`:

- Islands are spawned from prefab queues at runtime scattered positions. Position sampling uses `UnityEngine.Random.Range` in Deep Sea bounds.
- Island variants include Horseshoe, Blob, Round and Line. Their meshes/variants alone cannot determine a particular server's current island positions and rotations.
- Island map markers use the game's entity/network synchronization. The audited Rust+ map handler does not serialize this island layout.

Therefore the procedural `.map` plus local island artwork is insufficient to reconstruct the current Deep Sea layout. A verified runtime layout source (for example an operator-provided server export/plugin) is still needed. This pass does not add island terrain or claim that more main-world map syncing will produce it. Existing ocean/team-position support remains available.

## Callouts and signing

Three additional Launch Site labels use identifiable source objects: WEST ENTRANCE, EAST ENTRANCE and GREEN ROOM. Object IDs, coordinates and evidence are in `public/launch-entrance-provenance.json`. Twenty of 26 Launch labels now have source anchors; six nickname/open-area placements still need independent registration. Other monuments are not declared fully aligned by this change.

Nine additional Airfield anchors were extracted from `BuildPlayer-AssetScene-monument.9`, following each Transform to `airfield_1.prefab`. The original GameManifest pooled string verifies prefab ID 2720666271. These cover three hangars, three watchtowers, the office, the red card room and the train tunnel entrance. `public/airfield-anchor-provenance.json` records the selected object IDs and source-export hashes; `scripts/update-airfield-anchors.mjs` updates the catalog reproducibly. There are now 61 physical anchors across 14 non-Launch catalog entries. Known source objects remain distinct from unregistered guide nicknames.

Abandoned Military Base has four source variants (IDs 3965959566, 2778438472, 2940558852, 63296637). Their terrain/perimeter templates include procedural placement nodes; the inspected source roots do not provide a stable named MLRS/hangar layout. The supplied 3750 map identifies variant A but does not include the missing named structures as neighboring monument records. No guessed MLRS position is promoted to a physical source anchor in this pass.

Connect signing is prepared in the build pipeline, including timestamp verification and byte-preserving downloads for certificate-bearing installers. No trusted certificate/provider is configured, so the current build remains unsigned. Structural PE tests do not substitute for a real trusted-signature test.
