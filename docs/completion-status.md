# Completion and acceptance status — 16 November 2026

Deployed release: `20261116-nightfall-ocean-r51` (Test and Live verified after rollout). Both application containers and their private statistics collectors are healthy. Separate persistent-data backups and rollback image tags accompany each rollout. This report distinguishes delivered functionality from unverifiable claims; it does not claim exact commercial-site or game-engine parity.

## Delivered and verified

- Original artwork: all 1058 catalogue items exported from local ItemDefinition.iconSprite references, with source IDs/hashes. CH-47, Patrol Helicopter, Cargo Ship, Locked Crate, shared rotor and shop sprites exported from original UI prefabs. No game assemblies/bundles shipped.
- Map: Rust+/Rendered/Automatic source choice, 8K terrain, water/coast correction, north-up mapping, ocean extension, top-left grid IDs, monument overlays and callout master toggle. Seventeen Launch Site physical labels now use original composed transforms; remaining Launch labels use a registration against surveyed silo groups instead of the old global offset.
- Other monuments: 52 original physical anchors across 13 monument types, including both Excavator outputs. Guide reference placements remain a separate optional layer, with per-server/wipe admin calibration. Unsupported guessed Train Yard guide positions are suppressed.
- Genetics: real worker calculation from submitted genes; replacing bulk text/XML input, undo import, explicit append, manual edit, saved sets, ranked/grouped results, prerequisite recipes, cancellation and outdated-result invalidation. Custom-goal edits now invalidate results immediately. The supplied 22-clone fixture is in regression coverage.
- Conveyor: standalone theme-aware editor, all seven supplied native JSON templates/110 rules, 30-row game-format round-trip, blueprint/category and Max/Buffer/Min, 1058 original item images, capacity advice, team permissions and local favorites.
- Team statistics: authenticated Team Stats tab with PvP/Gathered/Looted/Gambling and wipe/lifetime choices; !stats [name] [lifetime], !deaths for locally observed deaths. Public RFN Monthly Quad EU page is queried by actual team Steam IDs through an isolated cache. Real Live collection verified for four team members. Unknown/unavailable data is not replaced with fabricated zeroes.
- Connect sound detection: optional separate native monitor, explicit local-output consent, no automatic capture, no microphone, no recorded/uploaded audio. Five source-derived cue fingerprints; one-hour admin/server/wipe-bound links; deduplicated unverified event feed, no trusted timer mutation. Stops on user close, Rust exit or hour expiry. All five dry clips matched locally; random noise rejected. Native window starts without capture or preselected consent.
- Demo, themes including bumbar, tool navigation/transparency, map navigation/ruler and existing core permissions have browser regression coverage.
- Separate Python A2S tracker: all 17 tests pass, including UDP protocol, sessions and authenticated API. It tracks names as requested, with no inferred Steam IDs or added RCON.

## Remaining factual limits / acceptance work

1. Full exact guide-name positioning on every monument is **not complete**. Nicknames without identified physical objects, modular Military Base variants and vertically stacked Dome rooms cannot be called surveyed coordinates. Original anchors and optional reference/calibration remain distinct. Do not restore distant guessed labels as exact ones.
2. Audio recognition is **Beta**, not field-validated in a running Rust match. Played recordings can also match; mixed game/music/audio levels may reduce recall. A local user must start the new monitor and consent to output monitoring; server deployment cannot start it on their PC.
3. Genetics is a bounded ranked search (24 inputs, 2 million layouts/generation), not proof of exhaustive optimality. Exact tie/planting-order behavior and identical RustBreeder internals are not verified. OCR of actual gameplay likewise requires user-selected screen capture.
4. The self-rendered `.map` background is terrain data, not Rust's fully shaded monument artwork. Rust+ source remains selectable for the game's supplied background. Higher pixel count does not add missing game textures/building detail.
5. The installed client exposes the ore-population eligibility filters and stone/metal/sulfur prefab variants, but no current live node list or verified distinct per-type distribution. No independent HQM-node locations are inferred. Separate precise resource positions or trustworthy type-specific probability maps need additional server/runtime data.
6. Integrated live A2S roster is now configured and verified at 168.100.161.127:28015. The separate Python session-history collector is deployed internally against this verified query endpoint. No Steam IDs are inferred.
7. Base/ship expansion remains explicitly deferred by the existing product direction. Game-accurate building physics, proprietary 3D-model parity and actual in-game Conveyor paste are not claimed by software-only checks.

No remaining item above is silently marked done. Tests and mock/demo checks do not substitute for these live/gameplay acceptance conditions.

Steady-motion update r22: Cargo, CH-47 and Patrol display now use linear between-snapshot interpolation. This avoids the repeated deceleration caused by easing each poll; no positions are extrapolated beyond the last confirmed destination.

## 15 November 2026 — genetics normalization r23

Fixed inconsistent normalization between direct route search, multi-generation input pooling and layout estimation. Lowercase/spaced duplicate gene strings are now normalized before deduplication and the 24-clone limit, so duplicates cannot displace distinct clones or inflate the search estimate. Null/invalid saved records are ignored consistently. Regression covers synchronous and worker-backed generation planning. App suite: 278 passed, 3 skipped; dashboard browser and native Connect checks passed. Deployment evidence: Versions/deploy-normalization-r23.log.


## 15 November 2026 — r24 validation and west tower anchors

Main Tower (watch_tower_b (1), object 10630) and Tower Building (warehouse_launch_site_a, object 31512) now use composed original prefab transforms instead of reference-image estimates. All calculation entry points reject invalid six-slot goal count objects, including empty-input calls, before worker dispatch. Original rotation and malformed-goal regression checks cover both changes.

## 15 November 2026 — Conveyor validation r25

Original item shortnames with spaces (military flamethrower) are now accepted consistently in the shared import/export validator and manual editor. Catalogue-wide native JSON round-trip regression checks every item; authenticated API tests save this item with its real ID. Booleans, arrays, objects and blank strings are rejected instead of coercing them into quantities or Weapons category zero. Numeric digit strings remain compatible with legacy backups.

## 15 November 2026 — Conveyor editor refinement r26

Live validation identifies the invalid quantity field, marks it accessibly and blocks Copy/Download/Save until corrected. Empty quantity inputs remain invalid instead of silently becoming zero (unlimited). Export preview is cleared while invalid, capacity advice is hidden until inputs are valid, and a ready status confirms valid native JSON. Browser regression covers empty/negative input, blocked actions and recovery. Desktop layout visually inspected.

## 15 November 2026 — Server Players r27

Standalone /players.html linked immediately below Track in the dashboard, with public online A2S names, search, connection duration, per-name Track/Stop controls and per-server persisted watch lists. Shared 30-second UDP polling; identical names and hidden names remain untrackable; no Steam IDs inferred. Query errors preserve stored presence and disable new tracking; server changes isolate targets, names and responses. Admin query-address setup is server-bound; viewers cannot mutate tracking or target configuration. Production query endpoint was subsequently discovered and verified directly using A2S_INFO and A2S_PLAYER: 168.100.161.127:28015, with the exact active RustForNoobs Monthly EU Quad server name. The admin API saved the target and the authenticated live list returned public player names. This adapter supports IPv4 and ordinary/split Source packets; compressed A2S responses return an explicit unsupported error.

Launch Site: Main Entrance now uses the original chainlink gate transform; Underground Train Entrance and Helipad are new physical callouts from original scene records. Seventeen original anchors, 26 labels total; remaining guide nicknames are still reference estimates.
## 15 November 2026 — r28 session collector and alias limitation

Verified actual UDP responses contain ordinary aliases such as johnna/kelly/tamiko rather than confirmed Steam identities. UI now explicitly labels this limitation. Python session collector deployed internally (no published port, bearer auth, non-root, persistent SQLite, no Discord webhook or Steam API enrichment configured). Seventeen Python tests pass. Node history proxy checks collector server address against active query target and exposes only name-based session fields. History button added; no identity is inferred from query aliases. App suite 287 passed, 3 skipped; dashboard tests passed. Session records cannot be treated as verified individual player histories.

## Recent Steam players (r29)

Connect includes an optional 64-bit helper reading the local installed Rust steam_api64.dll through SteamAPI_InitFlat and ISteamFriends v017. Read-only GetCoplayFriend/Count, GetFriendCoplayGame/Time, RequestUserInformation and GetFriendPersonaName. Filters app 252490, exports up to 500 IDs/names to a user-selected JSON file; no automatic upload, no DLL redistribution, no game-memory access. Local real Steam query succeeded. Website imports the list in this browser session and lets members save selected Steam-ID profiles to a persistent shared watch list. Presence is unknown, no current-server association inferred. Imported names are client-reported; selected saved profiles try public Steam name enrichment. A2S aliases remain distinct.

## r30 direct Steam sync and reported presence

Direct sync uses a member-issued ten-minute random one-time code (hashed in memory, owner/server-bound, replacement revokes old code). Connect explicitly confirms the HTTPS destination before sending; redirects disabled. Invalid payload does not consume code. Synced lists remain per user; watch lists are shared team data. Search Steam names/IDs in recent profiles. Native GetFriendGamePlayed provides optional app/IP/game/query-port observations for known Steam IDs; observations are timestamped and must not be treated as a complete roster or proof of offline status. Steam visibility governs availability. Local native query with this method succeeded. No inference by alias similarity.

## r31 browser pairing and in-place updates

Primary Steam sync no longer needs OTPs. Native app starts a three-minute browser pairing request; signed-in member explicitly approves; polling secret is separate from browser request ID. Device tokens are hashed on the server, Windows DPAPI CurrentUser-protected locally, expire after 30 days and can be revoked from the website. Permissions rechecked on every use. A user-confirmed in-place updater downloads the authorized HTTPS package, verifies SHA-256, accepts only known flat files, stages replacements, closes matching installation processes gracefully and backs up old files. Settings and server-profile JSON are not replaced. This version is the last manual installation needed to obtain the updater; subsequent updates can use the app button. Native sandbox checks verify replacement, settings retention, backups and DPAPI round-trip. Browser pairing tested without OTP.

## r32 tracked Steam presence monitoring

Connect can monitor only the selected Steam watch IDs every 60 seconds while its window stays open. Native reads are serialized; monitor starts explicitly and stops on window close. Uploads update bounded observations without replacing the recent-player library. Steam persona status distinguishes online from offline/invisible; missing game info never proves server absence. Server matches require IP and query-port equality. Rust+ team is preferred when available; observations older than two minutes become unknown. Website refreshes watch statuses every 15 seconds. No Steam Web API key is required for local Connect monitoring; no automatic Discord alerts are enabled.

## r33 Discord account linking and sign-in

Discord OAuth authorization-code flow requests identify only, verifies browser/session-bound expiring state and optional Discord issuer, exchanges codes only at fixed Discord endpoints, and stores no access/refresh tokens. Link Discord while signed into the intended existing ORP account; future Discord sign-in resolves that exact account. Unknown identities never create duplicate users; duplicate links and switching an existing link are rejected. Permissions remain the ORP account role. Unlink requires the ORP password. Client ID and secret can be configured by admin on Account, with exact redirect URI displayed; environment DISCORD_CLIENT_ID/SECRET override local settings. Secret never returned through settings endpoints. Live currently has no OAuth application credentials; real Discord sign-in remains unavailable until the application is configured in Discord Developer Portal and Account settings.
Redirects: https://rustplus.haschk.de/api/login/discord/callback and https://rustplus-test.haschk.de/api/login/discord/callback.

## r34 inheritance audit, crosshair and usability polish

Primary references checked: Facepunch Farming 2.0 (https://rust.facepunch.com/news/farming-update), official Farming & Genetics wiki. They establish six independent gene slots, stronger negative genes, same-crop planter crossbreeding and the explicit two-G-donors-replace-W example. They do not publish numeric weights or exact tie/planting-order rules. Existing 0.6/1 community model is retained transparently, represented as integer 3/5 units to remove floating rounding ties. New per-slot explanation shows center threshold, separate donor totals and possible results. Practical UI excludes ambiguous tie recipes by default; optional experimental tie estimates are not asserted to be real independent game probabilities. Tests cover official example, strict threshold, non-pooling distinct genes, exact 3.0/3.0 tie and conservative exclusion. Original client asset inspection did not expose authoritative server tie logic, so no unverified deterministic planting-order claim was added.

Tracking icon changed to crosshair. Steam watch search/status filter and status-first sort added; already-tracked actions stay disabled across redraw. Account display-label caching now invalidates on Discord identity changes, and Discord label is used when no Steam nickname is available.

## r35 Steam team avatar correction

Confirmed live Steam profile lookup returned the correct avatars.akamai.steamstatic.com image URL while the dashboard CSP allowed only self/data/blob images. Added HTTPS Steam-owned steamstatic.com image origins to both dashboard and genetics CSP variants; script/connect restrictions unchanged. Real-browser regression fulfills a Steam CDN image request and verifies decoding under the actual page CSP. Profile refresh keeps existing avatars instead of clearing them; missing avatars retry after 30 seconds. Images have descriptive Steam-avatar alt labels.

## r36 stable Connect builds and update checks

Connect packages are reused when all native/client/runtime/documentation/test inputs are unchanged and every cached archive/installer/checksum/version artifact still matches SHA-256. Changed native sources/checks or damaged artifacts force rebuild; ORP_FORCE_CONNECT_BUILD=1 bypasses reuse. The native payload embeds its input-derived build ID in runtime.json; connect-version.json stays server-side so older updater file whitelists remain compatible. The Update button checks the server build ID first and avoids download/reinstall when already current. Docker copies application files with node ownership directly, avoiding a full recursive chown on every image build. Web-only code changes no longer manufacture a new Connect version.


## r37 Windows installation

Setup now uses a stable per-server app directory, preserves JSON settings during reinstallation, rejects replacement while Connect helpers run, and registers an uninstall entry under Windows Settings > Apps. The uninstaller validates its exact per-user installation root and rejects directory links before removal. Native reinstall, settings retention, separate-server and removal-boundary checks passed, plus an isolated Windows registry registration check. Test and Live serve the same verified installer and are healthy. Existing portable installs need one Setup run to register with Windows; future in-place updates remain supported.


## r38 callout calibration reset

Admin Map Layers now exposes Reset callout calibration with confirmation. Only overrides for the current server/seed/size scope are removed; stale-map requests and non-admin users are rejected. Other wipe scopes remain intact. The client blocks reset during a drag or pending save, and blocks dragging during reset. Default positions are restored without changing the map background or source anchors. Existing calibrations are not automatically removed. HTTP persistence/isolation and dashboard browser checks pass; app suite 301 passed, 3 skipped.


## r39 per-location callout calibration

Calibrations now carry a validated monument-location key in addition to token and label. Multiple instances of the same monument retain separate corrections. Backend rejects keys not present on the current map and rejects ambiguous legacy writes. Existing token-only corrections are shown only when exactly one monument uses that token; exact per-location records take precedence. Drag, cancel and failed-save rollback use the complete identity. HTTP tests cover two same-token sites and preserve both corrections; legacy compatibility and unknown-site rejection are covered. App suite and browser checks passed. No additional unverified nickname positions were invented.


## r40 spLiX design and code-free primary workflows

Added spLiX Obsidian theme (navy/lime, translucent panels) across shared theme catalog; browser screenshot reviewed. Removed duplicate header population, keeping the right-side game clock population. Visibility/pageshow/online recovery invalidates map and reconnects closed or stale sockets; browser background throttling is not bypassed. Account import and map sync now use direct website-to-Connect links with internal expiring tickets instead of visible code inputs/copying. Audio Beta likewise hands its expiring link to the child via process environment; the monitor clears those environment variables and still requires explicit local-output consent and manual start. Native tests and unsafe account-link tests pass; updated browser suite verifies code-free sound dialog and spLiX. Full ongoing feature/performance audit is not claimed complete. Existing Connect must update to handle the new account/audio links.


## r41 team, chat and supported capabilities

Empty live vending search is replaced by an unavailable-data notice (demo and servers supplying actual shop markers keep the search). Facepunch changes page confirms removal of shop/event markers on 6 August 2026: https://rust.facepunch.com/changes . Added !queue, !server and !distance with real online coordinates. Team tab lists still-valid Connect-linked accounts plus last profile sync, never claims app process is online and never exposes device tokens/hashes. Team-chat display resolves Steam/team names; web sender prefix now resolves account Steam nickname instead of emitting a numeric account username. Unknown numeric names receive a neutral fallback. Player directional triangles require explicit player-marker rotation and expire after 15 seconds; missing direction is never inferred from movement. Global chat has no endpoint in installed/current rustplus.proto, so no fake global channel was added. No CA code-signing certificate in current-user or machine stores; user confirms none is available. Signing remains blocked on obtaining an identity-verified certificate/service, and SmartScreen reputation cannot be promised by a signature alone. Browser and native/app package checks passed, plus additional HTTP tests for name fallback and credential-free Connect list.


## r42 shop feature removal

Removed Shops navigation, quick-navigation entry, shop onboarding step, search renderer, shop map layer/markers and buy/sell chat commands (including aliases). Removed the public shop-search API. Old saved map layer flags are discarded. Item search/images and Industrial Conveyor remain available. Browser regression verifies the tab is absent; application suite passed. No Connect update required.


## r43 original train tunnel marker

Replaced platform-dependent metro emoji with the original Rust train sprite (path ID 5295905519637665295, 128x128) extracted from the installed textures bundle. The canvas tints the original white-alpha sprite black on a light circular marker; no generated substitute or item icon is used. Source texture IDs/ranges and output SHA-256 are recorded in the map artwork manifest. Shop removal is retained. Asset-integrity, application and browser checks passed.


## r45 urgent map rendering correction (includes r44)

Train sprite black tint is now computed once on a small cached canvas, eliminating canvas.filter on every marker draw across the full map target. In the local headless browser microbenchmark (1600x1000 canvas, 20 markers x 10 frames with readback), filtered path took 3031 ms versus 8 ms cached; these are not a user's hardware FPS measurements. Follow centering only dirties the scene when the offset actually changes, preventing idle full-map repaint. Dynamic base-image smoothing uses the normal low-cost path while retaining source resolution. Full application and browser checks passed. This release includes r44 scoped Connect resource caching and late-response rejection.


## r46 map overview bitmap

Large backgrounds prepare one 2048-edge overview via createImageBitmap while retaining the original. Draw selection uses physical target width AND height, including device pixel ratio; detail views still draw original pixels. Map/source switches close old overview bitmaps; late results close immediately, and failed/unsupported conversion falls back to the source. No world-coordinate or marker transforms change. Unit tests cover aspect ratio, detail selection, lifecycle, stale completion and fallback. Real-browser test creates an 8192x4096 source and verifies 2048x1024 overview versus original detail selection. Full app/browser package checks passed; Connect unchanged.


## r47 stable dashboard forms

Team chat and Console Helper ignore unrelated periodic state messages instead of replacing their forms. Focus preservation now includes textareas/selects and restores caret/selection direction using preventScroll. Composition input defers panel rebuilds until compositionend; pending state is cleared at logout. Browser checks verify the same chat input node/draft/selection survives live ticks, selection restores after necessary replacement, and deferred composition updates flush without losing the draft. Full application/package and browser checks passed; Connect unchanged.


## r48 cross-page design and usability pass

Standalone tools now use the same theme catalogue and color-scheme logic as the dashboard; pre-paint preference initialization recognizes spLiX. Genetics, Conveyor and Tracker all preserve spLiX on navigation. Shared navigation includes Server Players on each tool and remains reachable on small Tracker displays. Added actionable empty states for recent Steam profiles, filtered/empty watch lists and connected apps, with explicit connection-list load failure. Tracker requests now time out after 15 seconds and handle non-JSON gateway failures with understandable feedback. spLiX status colors now override inherited light-theme success/warning/error colors; real-browser contrast assertion verifies a certain-result badge meets 4.5:1. Desktop Genetics and mobile Tracker screenshots inspected. Application and browser checks passed. This is another bundled usability pass, not a declaration that every remaining factual acceptance item is complete.


## r49 trustworthy tracker refresh and mutations

Steam-watch reads now coalesce and expose loading/error/update status. A failed read preserves profile identity but explicitly changes cached presence to unknown/unavailable, never offline; successful reads restore source-derived presence. Track/remove writes are serialized, actions remain disabled through redraw and old in-flight reads are revision-guarded so a removed profile cannot reappear from a stale response. Focus/visibility return refreshes status immediately. Unit coverage checks coalescing, error/recovery, stale-read removal races and failed writes. Browser regression simulates a failed watch fetch and verifies visible error/unknown status then recovery. App/package and browser checks passed; no Connect update required.


## r50 Team Stats widget

Team tab now places a compact wipe-statistics widget directly after Tokyo Clock: combined kills, deaths and team K/D, source collection time, partial-member coverage and stale/unavailable messages. Missing entries do not become zeros; K/D is calculated from summed kills/deaths. Account/server/seed/wipe/member scope protects async results, frontend requests are coalesced and cached 60 seconds over the existing 10-minute backend cache. Open Team Stats navigates to the full panel. Unit aggregation and browser placement/unknown-data/navigation checks passed. Live API verified HTTP 200, status ok, three current team members all with statistics. Test/Live healthy; Connect unchanged.


## r51 night countdown and off-map ocean

Night transition text includes estimated real duration until sunrise derived from Rust+ dayLengthMinutes, using the same clock model as the dashboard. Phase metadata routes the optional night-only announcement without enabling dawn messages or double-sending existing day/night subscriptions. Live nightfall chat explicitly enabled via admin API; Test remains disabled because both standalone instances target the same Rust team. Reconnect initializes phase silently. Invalid times do not trigger changes; missing day length retains the sunrise-clock fallback. Tests cover transitions, midnight, invalid data and routing. No actual future sunset/chat delivery is claimed observed yet.

Live Deep Sea diagnosis: Rust+ still returned the main-world 2875px JPEG while a team member was at x=-4025.8, y=-97.5. Ocean fill previously clipped to the main-world rectangle, causing black off-map follow views. Fill now covers the viewport independently; supplied off-map team positions remain visible and a coverage notice explains absent terrain. Browser pixel regression centers on (-4026,-97), verifies ocean color and the team dot. This does not supply procedural Deep Sea island terrain that Rust+ has not returned. Full app/browser checks passed; Test and Live healthy.
