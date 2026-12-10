# Next update priorities — 16 November 2026

User priorities: Callouts, actual Deep Sea terrain, Connect signing, Genetics Lab accuracy/parity. Cosmetic additions do not substitute for these deliverables.

## 1. Callouts

Revisit the remaining Launch Site nickname anchors and register Train Yard guide locations against identified objects before adding more labels. Audit the other supported monuments for wrong prefab variant, rotation, extent and saved calibration overrides. Keep physical source anchors, owner-calibrated positions and guide estimates distinguishable.

Acceptance: reference screenshots match the actual buildings at close zoom; coordinates survive yaw, pan, zoom and source switch. Repeat monument instances remain isolated. A smaller guessed rectangle or labels merely appearing inside the compound is not sufficient.

Current evidence: 20 Launch Site anchors out of 26 displayed labels use identified original objects, including both upper entrances and Green Room; 78 physical anchors across 14 other monument entries. Train Yard now has eleven source-based labels, Power Plant seven and Water Treatment twelve, alongside nine Airfield anchors. These counts do not establish full accuracy or completeness. See `surveyed-callouts-r55.md` for the additional source registrations.

## 2. Deep Sea terrain

Investigate client map/cache data and current protocol/background/zone metadata for a real Deep Sea source. Verify its coordinate system and lifecycle independently from the procedural main island. Never infer island locations from the main-world seed or draw placeholder terrain as real.

Acceptance: actual islands/terrain from a verified source align with live supplied team positions. Switching areas cannot reuse unrelated terrain. If data is unavailable, explicitly report the unsupported portion instead of claiming completion.

Current evidence: in the reported session Rust+ returned the main-world JPEG while spLiX was at roughly (-4026,-97). r51 fixes the black viewport and preserves supplied positions; it does not supply island geography.

Dedicated-server audit now confirms `AppMap.background` is an RGB ocean color and the Rust+ map handler serves the main terrain cache. Deep Sea islands are runtime entities; their actual layout is not included in that response. See `server-source-audit-2026-11-16.md` for method names and binary provenance. No further main-map upload is presented as the solution to missing island terrain.

## 3. Genetics Lab

Compare the existing 22-clone fixture and deliberately constructed equal-weight cases against source-backed game behavior and RustBreeder. Inspect actual plant gene assets/server rules where available. Keep uncertain tie estimates optional until planting order/tie resolution is verified. Document every source, crop constraint, center inclusion rule and search bound.

Acceptance: reproducible fixture results, per-slot explanations and planting instructions; no ambiguous recipe advertised as a guaranteed outcome; UI controls and input replacement agree with calculation inputs. Exact RustBreeder internals are not claimed by matching one example.

Current evidence: current dedicated-server methods have now been inspected directly. Ties use strict running maxima in a shared donor enumeration order, not independent random slot choices. ORP implements that behavior and removes fabricated percentages/impossible mixed genotypes. The numeric profile is now traced to original `generic.genes` and verified for all fourteen plant prefabs, including Black Berry. Planting-order persistence remains a separate limit; exact RustBreeder parity is not claimed. See the server-source audit.

## 4. Connect signing

Prepare signing of the three companion executables before ZIP creation, then sign the payload-bearing installer. Verify the signer, SHA-256 signature and trusted timestamp before publishing. Checksums and cache IDs must describe the final signed bytes. A certificate-bearing installer download must remain byte-for-byte unchanged.

Implemented locally: optional certificate-store/SignTool hook; unsigned builds remain available explicitly. Cache fingerprints include signing identity/timestamp configuration. Download handling preserves certificate-bearing PE32/PE32+ files and rejects malformed certificate tables. Tests use structural fixtures, not a real trusted signature.

External requirement: user has no certificate/provider yet. Identity verification and access to a trusted code-signing key/service remain required. Do not replace this with a self-signed certificate or disable Windows trust checks. A trusted signature does not guarantee immediate SmartScreen reputation.

Signing variables: `ORP_SIGN_CERT_THUMBPRINT`, `ORP_SIGN_TIMESTAMP_URL` (HTTPS), optional `ORP_SIGNTOOL_PATH`. Key access stays in the current user's Windows certificate store/provider; no private key/password belongs in this repository. Signed generic installers require entering the application URL in Setup because appending an origin trailer would modify the signed artifact.

References:

- https://wiki.facepunch.com/rust/Farming
- https://rust.facepunch.com/news/farming-update
- https://github.com/liamcottle/rustplus.js/blob/master/rustplus.proto
- https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options
- https://learn.microsoft.com/windows/apps/package-and-deploy/smartscreen-reputation

r53 is now deployed to Test and Live at `/opt/openrustplus/releases/20261116-priorities-r53`. Both app and stats containers are healthy; both public health endpoints report Rust connected. Archive SHA-256: `74d516b14965649bd3411e3d20ddfe3cc4279e1f18837be1f4aae57fca8f1ac7`. Validation: 326 app tests passed, three skipped; dashboard browser QA passed; Node 22 containers replayed the shared-order genetics regression and verified 20 source anchors. Separate volume backups and rollback images exist. This deployment does not complete the six remaining Launch callouts, other unresolved monument alignment, actual Deep Sea island terrain, trusted Connect signing, or full RustBreeder parity.

Superseding release r54 is deployed to both environments at `/opt/openrustplus/releases/20261116-profile-airfield-r54`. Archive SHA-256: `fb63d7320102a467a49558ec90068e26608f78041672cdceaa2d4d0d0a2b83a9`. 330 tests passed, three skipped; browser QA included actual Black Berry XML import/worker calculation and the original 22-clone fixture. Node 22 checks verified the original profile, Black Berry routes and nine Airfield anchors in both containers. Public pages/profile/provenance endpoints and health checks passed. Backups and rollback image tags are recorded in `Versions/deploy-profile-airfield-r54.log`. The remaining callout registrations, runtime Deep Sea layout, trusted signing and full RustBreeder parity remain open.

Latest release r55 is deployed on 17 November 2026 to Test and Live at `/opt/openrustplus/releases/20261117-surveyed-time-r55`. Archive SHA-256: `1ef26450d75d906cd2f76762c363fbcfbe060a620880804d6a972ae13b1f00cb`. 337 tests passed, three skipped; dashboard browser QA passed after fixing a readiness race in the test's layer-control assertion. Both Node 22 containers verified 78 physical non-Launch callouts and the sunset-minute command. A read-only authenticated live snapshot verified the actual 80-minute cycle and a formatted reply containing real minutes until sunset; no extra in-game message was sent. Both public health endpoints report Rust connected. Separate backups and rollback tags are in `Versions/deploy-surveyed-time-r55.log`. This release does not complete the remaining Launch nickname registrations, actual Deep Sea terrain, trusted Connect signing or full RustBreeder parity.
