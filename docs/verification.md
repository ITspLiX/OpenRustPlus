# Verification commands

- `npm test`: application unit and HTTP integration checks. Browser checks skip unless `ORP_TEST_CHROME` is configured.
- `npm run test:browser`: detects Chrome/Edge and runs the credential helper suite with real headless browser checks enabled. It fails if no browser is available instead of silently skipping them. `ORP_TEST_CHROME` can override the executable.
- `npm run test:connect`: Windows native form, profile, handoff, cancellation and retry checks, using a simulated helper.
- `npm run build:connect`: runs native checks, compiles the launcher and packages the matching helper.
- `npm run package:deploy`: runs application and native checks and creates a deployment archive with file hashes. Run browser checks separately on the build PC.

The credential-helper suite has been run with real Chrome: 16 passed, zero failed or skipped. Browser tests use local pages and temporary profiles, without Steam credentials or disabled browser sandboxing. They cover rejection of untrusted-origin tokens, timeout cleanup and cancellation cleanup.

The live FCM import, Rust+ pairing, companion connection and real Rust+ map have been verified. RustMaps alignment and farming rasters still need the matching map data or a configured RustMaps key. Actual Docker builds and deployment checks are recorded in `deployment-status.md`. The Base and Ship Builders retain the simulation limitations described in `premium-feature-parity.md`.

## Current release scope

The dashboard follows the requested slim layout: no Ships tab, builder launch shortcuts, foundation overlays or heading controls. Saved builder plans and standalone pages remain available; further builder expansion is deferred. Core priorities are the paired-server map, farming layers, devices, team, Steam login, dashboard invitations and Connect.

Additional automated coverage checks discarded Rust responses after connection replacement, switch-command deduplication and failure recovery, private import-status receipts, malformed/oversized WebSocket messages, RustMaps image proxy authentication and size limits, and preservation of an explicitly cleared farming selection. Connect's success wording confirms configuration import separately from actual Rust server pairing.

## Remaining live acceptance checks

1. HomeLab deployment, separate persistent volumes, container health, public HTTPS authentication and authenticated WebSocket snapshots are verified on live and test. The user confirmed browser sign-in. See `deployment-status.md` for the deployed release and routing evidence.
2. Live Connect import, FCM registration, Rust+ pairing, companion RPCs, map retrieval, team and marker polling have been verified.
3. Live does not yet have a RustMaps key or matching resource raster. Load the paired server's `.map` file or configure a RustMaps API key in Admin, then verify farm and animal layers. Compare monument/player positions after the RustMaps render is enabled.
4. Live currently has no paired smart devices, so real switch actions cannot yet be checked. Discord webhook delivery is configured but still needs a deliberate test from Admin.

Deployment archives include `DEPLOY-MANIFEST.json`. Run `node scripts/verify-deploy.mjs` in an extracted release to detect missing or changed listed files. This is an integrity check, not proof of the live acceptance steps above.
