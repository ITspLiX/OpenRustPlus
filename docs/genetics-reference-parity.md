# Genetics Lab reference parity — 14 November 2026

Reference: https://rustbreeder.com/ (public application controls and documentation inspected). Implementation is independent; no reference code or artwork is shipped.

Implemented workflows (including releases r12/r13):
- Inline six-slot gene editing, the supplied 22-clone sample, bulk text/XML paste, manual-slot import and XML export.
- Separate saved clone library and named batch snapshots. Input and search options persist locally. Calculating saves input genes to the clone library without duplicating the same crop/genotype.
- Minimum/maximum surrounding-clone range, repetition on/off, generations, next-generation population, custom per-gene ranking and minimum tracked score.
- Separate inheritance weights: G/Y/H 0.6, W/X 1; custom scores never change inheritance.
- Multiple whole-genotype outcomes from actual donor enumeration orders for optional tied layouts; minimum G/Y/H and order-independent-only filters. The former independent-slot probability model was removed in r53.
- Ranked results are grouped by crop/genotype, with previous/next recipe navigation, 12 unique results per page, and recipe copying including prerequisites.
- Actual prior-generation recipes retained with generated inputs; recursive prerequisite display, planter preview, add-result action.
- Background worker calculation and cancellation. Input limit 24, retained recipes configurable to 120 per generation, evaluation limit 2 million layouts per generation. It is a bounded ranked search, not unlimited exhaustive proof.
- Optional local-only image/screen OCR. User chooses screen or screenshot, marks a region, reviews recognized genes before importing. Screen scan can repeat every 2 seconds; capture tracks stop on navigation. Model/runtime are hosted by ORP, loaded lazily.

Remaining differences:
- No claim of exact RustBreeder visual parity or identical internal algorithm.
- Worker selection supports 1–8 browser workers, capped by reported hardware concurrency. Partition and single-worker results are regression-tested for identical ranking and source trees.
- Server donor-order dominance is now verified; the UI does not infer guaranteed planting-order persistence. Conditional recipes show no invented percentage.
- Real game OCR accuracy depends on font, resolution and region. Browser QA verifies local model loading, WASM/CSP and a known rendered six-gene sample; actual Rust window capture still requires a user-selected screen.
- Existing Farm/Tea/Livestock views are ORP additions, not replicas of RustBreeder.

Validation: engine option tests, supplied 22-genotype fixture, browser edit/save/clear/reload/results/filter/cancel checks, actual browser OCR smoke test, and complete deployment checks.

Simple workflow release r16: primary input/goal/result flow; advanced controls, saved/export/scanner tools and alternate results remain available in disclosure panels. Mobile clone list starts collapsed. Prerequisite recipes are displayed in post-order (breed prerequisites before dependent clones), shared prerequisites are listed once. The underlying inheritance and search math are unchanged.

## r34 inheritance audit, crosshair and usability polish

Primary references checked: Facepunch Farming 2.0 (https://rust.facepunch.com/news/farming-update), official Farming & Genetics wiki. They establish six independent gene slots, stronger negative genes, same-crop planter crossbreeding and the explicit two-G-donors-replace-W example. They do not publish numeric weights or exact tie/planting-order rules. Existing 0.6/1 community model is retained transparently, represented as integer 3/5 units to remove floating rounding ties. New per-slot explanation shows center threshold, separate donor totals and possible results. Practical UI excludes ambiguous tie recipes by default; optional experimental tie estimates are not asserted to be real independent game probabilities. Tests cover official example, strict threshold, non-pooling distinct genes, exact 3.0/3.0 tie and conservative exclusion. Original client asset inspection did not expose authoritative server tie logic, so no unverified deterministic planting-order claim was added.

Tracking icon changed to crosshair. Steam watch search/status filter and status-first sort added; already-tracked actions stay disabled across redraw. Account display-label caching now invalidates on Discord identity changes, and Discord label is used when no Steam nickname is available.

## r53 server-rule correction

The r34 uncertainty described above is superseded for the actual dominance method by the dedicated-server audit in [server-source-audit-2026-11-16.md](server-source-audit-2026-11-16.md). The server iterates planter children, accumulates Float32 donor weights, retains the first gene to reach a tied maximum, excludes the center, and only overrides the center on a strictly larger total. Optional tied searches enumerate shared whole-donor orders; they no longer independently combine slots or assign a 1/64 chance to an impossible mixed result. Conditional prerequisites stay conditional. Default searches continue to exclude order-dependent layouts. The persistence of planting/enumeration order across reloads is not verified by this audit.

## r54 original crop profiles

All fourteen supported plant prefab/property chains have now been traced to the original `generic.genes` asset. Its numeric Float32 crossbreeding weights feed the engine directly, and the UI derives its crop options from the same verified manifest. Black Berry is now available for manual and XML imports and calculations, with strict same-crop isolation. Exact Unity Int64 property references are stored as strings to avoid JSON rounding. This closes the previous numeric-profile uncertainty for the inspected installed assets; it does not establish RustBreeder's proprietary search behavior or guarantee planter enumeration order after reloads.
