# HomeLab deployment status

Verified on 13 November 2026. This records deployed state, not completion of every live acceptance check.

## Latest test preview

- Test release: `/opt/openrustplus/releases/20261113-033807`, 171-file archive `OpenRustPlus-deploy-2026-11-13T03-38-07-811Z.zip`, SHA-256 `1a7ba8e749c890c789642e2aff88a3fa5a370a87fbbf873aae7802a7504a1155`.
- The test demo loads a copy of the live server's rendered Rust+ map image and matching map metadata from its test data volume. The live and test image hashes were verified identical; both report 2875×2875 image dimensions, map size 3750, and 69 monument coordinates.
- Test also includes the collapsible icon rail, selectable Pippo anime theme artwork, cargo ship harbor countdown, oil-rig Chinook crate timer, and a Train Tunnel icon without a map caption. Its hover label uses the generic tunnel name. Test HTTPS health returned 200 and the demo connection reports healthy. The demo includes simulated players and events.
- Live remains on the previously verified rail/key-link release; the new theme, timer logic, and demo-map loader are currently test-only.

Discord check: Live has an outgoing Discord webhook configured, but no bot token, application ID, public key, guild ID, or alert channel ID. The webhook can post alerts but cannot receive chat commands. The current bot implementation accepts registered slash-command interactions only; ordinary channel messages need a bot Gateway listener and the Discord Message Content intent.

## Hosts and routing

- Proxmox container 109: Debian 13, unprivileged LXC, LAN `192.168.178.98`, Tailscale `100.116.82.3`.
- Disk check after resize: 122 GB total, 115 GB available at deployment.
- Docker 29.9.3; Compose 5.7.1.
- Google VPS: Tailscale `100.111.27.86`, public IP `34.39.104.77`, Caddy system service.
- Intended route: public HTTPS on the VPS, then Tailscale to the application container. Docker's TCP socket is not exposed.

## Deployed applications

| Environment | Compose project | Image tag | Tailscale port | Data volume | State checked |
|---|---|---|---|---|---|
| Live | orp-live | openrustplus:live | 8080 | orp-live_orp_data | Healthy; real paired Rust server connected |
| Test | orp-test | openrustplus:test | 8081 | orp-test_orp_data | Healthy; simulated demo server |

Release directory: `/opt/openrustplus/releases/20261113-023938` (UTC timestamp).
Source archive: `OpenRustPlus-deploy-2026-11-13T02-39-38-959Z.zip`.
Archive SHA-256: `9e4c94581f99db551dd15a4d4fe49d95ef40969df6f642fca43ca5dbaaaa676e`.
The 165-file archive passed packaging integrity checks locally and on the Docker host. Test was rebuilt and verified before live. Previous images and a private live volume backup were retained for rollback.

On 13 November the imported account's FCM connection and server pairing push were verified live. The push used a UUID-only modern companion endpoint, which the old parser incorrectly saved without an IP and with an undefined port. The new companion transport was verified against the actual server before deployment. The existing server entry was repaired through the authenticated application API using its matching pairing history, preserving local ID and devices. A private volume backup was saved as `/opt/openrustplus/backups/live-before-companion-20261113.tar.gz` before repair. Live reached connected state and served a genuine 2875×2875 JPEG map (710402 bytes) for the 3750-size RustForNoobs server. Live info, time, team and marker RPCs passed. The application suite passed 170 checks with 3 browser-dependent skips; native installer/launcher checks passed. RustMaps alignment, farming spawn data and real device actions remain to be verified.

Connect now has a single-file Windows installation wizard. The website's primary download is the personalized Setup.exe; the portable ZIP remains available. Native checks verify installation confirmation, embedded app/runtime extraction, Start menu shortcut creation, URL-only configuration and separate folders per origin. Public HTTPS installer downloads, their origin profiles and SHA-256 responses passed on test before deployment to live. The application suite passed 167 checks with 3 browser-dependent skips; native launcher and installer checks passed. Actual Steam/FCM pairing remains separate from installation.

The latest launcher fixes swallowed helper errors and progress counters that advanced on error messages. A larger status area explains missing codes and reports safe browser/service/network errors. New native regression checks verify those paths. Live FCM and Expo registration succeeded with the bundled Node.js 22.23.5 runtime without printing credentials; all 16 Chrome helper checks passed under that runtime. This does not prove the user's Steam sign-in/import. Reading the user's open Connect window through computer use was denied by its application permission; no alternate UI inspection was attempted. Existing installed clients need the updated installer; changing the website does not update an already-running executable.

This release adds a visible Download Connect header button and setup dialog for every signed-in user. The personalized archive contains only the public installation URL, so viewers can download it; import-code issuance and account import authority remain administrator-controlled. The user confirmed public access and Steam sign-in after the router's negative DNS cache expired. At the user's explicit request, their existing linked Steam account was promoted to administrator through the application API and the saved role was verified.

Independent settings and randomly generated credentials are stored in `/opt/openrustplus/config/.env.live` and `.env.test`, mode 0600. They are not in source archives or this document. Use these absolute environment paths with Compose from the release directory. Do not overwrite them on upgrade.

## Completed checks

- Recovered both applications after the 13 November Proxmox restart. Docker had attempted to bind before the Tailscale IP existed, then retained empty network attachments. Recreated both containers using existing data volumes; both public HTTPS health endpoints returned 200 and the real Rust server reconnected. Authenticated public WebSocket delivery, the 2875×2875 map and four team members were verified again. Installed a Docker systemd pre-start address wait and enabled an OpenRustPlus boot unit. Four host-side Python readiness checks and systemd unit validation passed; another full host reboot was not performed.

- The 13 November release adds a direct **Set up farming map** action from the empty farming panel to the RustMaps/map-upload settings. This points admins to the matching `.map` input needed to generate farm and animal spawn rasters. App tests passed (170 passed, 3 browser-dependent skipped), the 16 real Chrome helper checks passed, and the test and live images both became healthy. Public live HTTPS login, installer/profile/checksum, authenticated WebSocket, Rust connection, 2875×2875 map and four team members were reverified after promotion. The RustMaps key is not configured and no matching farming raster is loaded yet.

- Both images built on the actual LXC and reached Docker health status healthy.
- Both health endpoints are reachable from the development PC and the Caddy VPS over Tailscale.
- Password login, admin identity, secure cookie flags and rejection of cookies from the other environment passed on each deployment.
- Steam sign-in start URLs use the correct HTTPS callback origins.
- Each personalized Connect ZIP contains its own environment's public URL.
- Caddy configuration was backed up, validated and reloaded with two additional sites. Existing `vault.merz-edv.eu` and `rust.merz-edv.eu` routes remain present.
- Caddy backup: `/etc/caddy/Caddyfile.before-openrustplus-20261112-215139`.

## Remaining checks

Both public hostnames resolve to `34.39.104.77` through DNS-only A records added by the user. Valid Let's Encrypt certificates and public HTTPS health, password login, secure cookies, admin identity and authenticated WebSocket snapshots passed on both sites. Checks used the correct hostname/SNI and normal certificate validation, with the verified VPS address pinned while local DNS negative caches expired.

The final automated public browser-page inspection was blocked by a saved browser permission denying access to the live origin; no workaround was attempted. The user subsequently confirmed browser access and Steam sign-in and provided successful Connect import evidence. Real FCM receipt, server pairing, companion connection and server-map retrieval now pass. User-visible map rendering/alignment, RustMaps configuration, farming layers and real device effects remain to be checked. Test uses simulated data.

Compatible overrides for protobufjs, request's form-data and qs reduced the dependency audit to 11 moderate findings, with no high or critical findings. Legacy request/tough-cookie/uuid/file-type chains still require remediation or reachability assessment. Fixed push-protocol wire fixtures pass with the updated protobuf runtime. Application checks: 166 passed, 3 browser-dependent skips; the separate browser suite passed all 16 checks. Native Connect checks and actual Linux Docker builds also passed. This does not establish successful real FCM registration or Rust pairing.

## 14 November — tools, themes and renderer responsiveness

Test and Live release: `/opt/openrustplus/releases/20261114-tools-themes-r2`.
Archive: `OpenRustPlus-deploy-2026-11-14T11-09-46-783Z.zip`, SHA-256 `e30611fad2349c3e9ff8c18ae9ca97631d28fc858cff4bcad041b09d75953fae` (230 files).

New selectable themes: bumbar (original military hangar artwork), Nordlicht, Field Notes. Preferences apply without reloading the map. Added map ruler and Ctrl+K navigation. Map parsing/rendering runs in a single background worker; terrain image responses stream from disk, and ocean padding no longer duplicates the full-resolution canvas. Fixed heatmap margins and overlapping river/ocean masks. Guide-based callouts for 13 other monument types are available through an optional reference layer, disabled by default because exact building coordinates have not been surveyed. The API capability audit is in `rustplus-capabilities.md`; event timers are explicitly marked as estimates.

Verification: 233 application tests passed, 3 skipped; native Connect checks passed. The real headless dashboard check passed demo loading, all three new themes, preference persistence, quick navigation, ruler input, all 22 user genes, worker breeding results and the standalone Conveyor editor. Local processing of the user's 3750 map to 8192 pixels took 39.4 s with a maximum measured main-process event-loop delay of 26 ms. This is a local measurement, not server render throughput. Live cached terrain was refreshed with this image and 80 prefab anchors, retaining the previously confirmed seed binding. Both public health endpoints returned healthy/connected after deployment. Separate volume backups, rollback images, and pre-update terrain image/metadata backups were retained.

## Callout calibration release — 14 November

Admin map layers now include “Calibrate callouts · drag labels”. Corrections save per server ID, seed, map size, monument token and label. Other viewers load the saved positions; reload the map to pick up another administrator's edits. Dragging across a wipe cannot overwrite the new map. Read access is authenticated and writes require admin. Failed saves restore the previous label position. Changes survive container replacement in the named volume's callout-positions.json. This is a placement tool; the guide reference layouts remain unverified and optional.

Release: 20261114-callout-calibration-r3. HTTP checks cover admin/viewer permissions, persistence, wipe isolation and stale-write rejection. Dashboard browser checks passed. All release and native installer checks passed before deployment. Separate Test and Live backups and rollback tags were retained.

## Original Train Yard anchors — release 20261114-original-anchors-r4

The close-zoom default monument layer now places WATER TOWER, COAL UNLOADER and POWER GENERATOR using original Train Yard Transform coordinates and map prefab ID/yaw. Prefab ID and a sub-metre match to the Rust+ monument marker are required. These three original anchors are independent of the optional approximate guide layouts; admin corrections still take priority. Selective UnityFS inspection/extraction utilities and the source-coordinate provenance are documented in rustplus-capabilities.md. Other callout positions remain unfinished. Local source scene SHA-256: 097b27c617e3d3b363f0534b9890e55f027f90d2660eb7ba1d0ab10819165964. Original scene files are outside the deployment archive. Application, browser and native Connect checks passed before packaging; deployment retains separate volume backups and rollback images.

## Release 20261114-original-catalog-r6

Master Layers → Callouts now disables every callout family, including the optional reference layer, and remembers the selection. Original landmark catalogue extended to 39 physical anchors across 12 prefab types; repeated cranes and turbines have distinct calibration identities. Source transforms were extracted selectively and the inspection process was stopped after extraction. Full guide-name coverage and room-level identification remain incomplete, particularly Sewer Branch, modular Abandoned Military Base and stacked Dome interiors. Backend/library checks, the browser master-switch persistence check and native installer checks passed. Separate environment backups and rollback images accompany this release.

## Releases r17–r21 — 14 November 2026

Current live/test release is 20261114-audio-events-r21. r17 corrected bulk gene replacement and stale results; r18 exported the four requested original map event sprites plus rotors; r19 introduced the private RFN statistics collector and Team Stats/!stats integration; r20 bundled all 1058 original item pictures, the original shop sprite and source-registered Launch Site anchors; r21 added opt-in local-only sound matching and server/wipe-bound one-hour reporting links. Both application and collector health checks pass. Native ZIP contents, all bundled artwork, unauthorized audio rejection and the space-containing game item shortname endpoint were verified in both Docker environments. See completion-status.md for exact acceptance limits.
