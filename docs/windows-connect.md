# Windows Connect

The main **Download Connect** button now offers **OpenRustPlus-Setup.exe**. Run it and follow Welcome → Install → Finish. It installs the app and portable Node.js runtime under your user's Local AppData, creates an OpenRustPlus Start menu shortcut and optionally opens Connect. It does not require elevation or install a background service. The installer and launcher are currently unsigned.

The website personalizes the installer with its public HTTPS origin only. One-time codes and account credentials are never embedded. Installations for different origins use separate folders and shortcuts. Reinstallation replaces the stable app directory, preserves local JSON settings and updates the shortcut. Close Connect and helper windows first. Each installation appears in Windows Settings > Apps as OpenRustPlus Connect (server), with an Uninstall action. Account-link credentials are retained for reinstallation. The portable ZIP remains an alternative.

After installation, create a fresh one-time code in website Admin, paste it into Connect and complete Steam login. Installation alone does not register FCM or pair a Rust server. The profile, Steam flow, cancellation and automatic import remain supported.

For farming data, open **Heatmap** or Admin and choose **Fetch matching .map file with Connect**, then **Open Connect and fetch map**. The installer registers the `openrustplus://` link so Connect can start the local scan without opening a file picker. Connect checks the active server's map size and seed, scans the Rust `maps` folders in the Steam libraries registered on this Windows account, and uploads the newest exact match. The short-lived code is bound to that server and can be used once. If no match is found, join the server in Rust once so its map is cached, then create a fresh code and retry. If the app does not open, copy the displayed code into Connect manually. Custom maps remain available through Admin's manual upload.

In Admin, create a one-time direct import code and download **Windows Connect ZIP**. Extract the whole archive before opening the executable. It includes the matching credential helper and these instructions. Chrome or Edge is required. The portable bundle includes its own Node.js runtime.

Choose **Download Connect for this server** in Admin. This ZIP already includes `OpenRustPlus-server.json` beside the executable, so Connect fills in your installation URL automatically. Its SHA-256 link verifies this personalized archive. The profile contains only the configured public installation URL, never the import code or account credentials. The generic ZIP under `/tools/` remains available; **Download server profile** supplies its separate profile. Restart Connect after replacing a profile. Invalid or oversized profiles are rejected and the URL can still be entered manually.

Run `npm run build:connect` on Windows to compile and package the current launcher and helper together. This writes `public/tools/OpenRustPlus-Connect.zip` and its SHA-256 checksum. Build the bundle before building the Docker image; the image includes the prepared public downloads. Packaging uses a temporary executable so a running desktop launcher does not block a new build.

The build first runs `npm run test:connect` automatically. These native checks construct the form, validate HTTPS and loopback URLs, and launch Node with a simulated helper to check code clearing, progress reporting, success, and retry after failure. They make no Steam or Google requests. A successful live login still requires your Steam session.

The native `OpenRustPlus-Connect.exe` runs without PowerShell script execution. Keep it beside `rustplus-config.mjs` and open it normally. If no bundled node.exe is present, Node.js 22 or newer must be installed. The executable is currently unsigned. Source is provided in `public/tools/Connect.cs`.

Build it from a Windows terminal at the project root:

```powershell
& C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe /nologo /target:winexe /out:public\tools\OpenRustPlus-Connect.exe /reference:System.Windows.Forms.dll /reference:System.Drawing.dll /reference:System.Web.Extensions.dll /reference:System.Net.Http.dll public\tools\Connect.cs
```

The optional WPF script prototype can also be run where script policy permits:

```powershell
powershell.exe -STA -File .\OpenRustPlus-Connect.ps1
```

Paste the application URL and the one-time code into the window, then choose **Connect with Steam**. Complete the browser login. The helper sends the configuration to your installation without saving a local credential file. Codes expire after five minutes and are single-use. **Open web application** returns to your installation.

Use **Revoke code** beside the website's code field to invalidate an unused code immediately. Only the administrator who issued it can revoke it. Imports also recheck that the issuing account still exists and remains an administrator. Revocation prevents a later import; it does not remove an account that has already been imported or close the helper's login browser. Use the desktop window's **Cancel connection** to stop that browser flow.

While Admin stays open, the code's inline status checks for completion every three seconds. Only its issuing administrator can read the short-lived receipt, which contains state and expiry rather than credentials. A terminal result clears the displayed code. “Configuration imported” confirms that the server accepted the configuration; Rust server pairing and connectivity remain separate steps. Leaving Admin stops polling; receipts are memory-only and disappear after a server restart.

While connecting, the main button becomes **Cancel connection**. It signals the helper to abort network requests and clean up its temporary login browser. Wait for cleanup before retrying. Cancellation cannot reverse an account import already completed by the server; check the web application if cancellation races with completion. Native signal delivery and cleanup after loading a local page in real headless Chrome have been verified without Steam credentials.

The compact charcoal window uses orange accents and rounded light-grey controls. Steam login remains in Chrome or Edge. The launcher requires HTTPS except for localhost previews and passes the one-time code to its child process through the environment rather than command-line arguments. It clears the code field when connecting.

If Windows reports that script execution is disabled when opening the optional WPF prototype, use the packaged native executable instead. The native launcher does not need PowerShell execution. The project does not change PowerShell policy. The Node.js command in Admin remains an alternative.

Runtime WPF construction and automated helper tests do not prove a successful live Steam login. That final check requires a fresh code from your installation and your Steam session.

The native executable has been opened and visually checked on Windows: both rounded grey controls render correctly on the dark background, and submitting an empty URL displays validation without starting a login. Pressing Enter submits the connection form. Live Steam login remains unverified.

Connect now keeps a larger status area visible and explicitly explains that a fresh one-time code is required before Steam can open. Push registration happens before browser login. Helper errors are classified into safe messages rather than discarded or counted as progress; missing browsers, rejected requests, timeouts and network failures remain visible after the child process exits. No tokens, codes, raw response bodies or stderr are displayed. Native tests cover missing-code guidance, specific browser/service failures and errors not advancing progress. The bundled Node.js 22 runtime has separately completed live FCM and Expo registration and passed all 16 local Chrome helper checks; this does not prove the user's Steam login or import.

To prepare a portable bundle, run npm run prepare:connect-runtime before npm run build:connect. The preparation command downloads the official Windows x64 Node.js 22 archive, verifies its published SHA-256, and includes its license. The runtime stays beside the launcher and does not install Node.js on the computer.

## Local sound events (Beta)
Use Events → Link Connect sound events on the website, then paste the one-hour code in Connect → Local sound event detection. Start Rust, review the explicit output-audio consent and click Start. The monitor uses WASAPI loopback on the default playback device, which includes every application on that output; it does not capture microphone input. It stays off by default, stops on user request, monitor close, Rust exit or one hour. The small rolling audio buffer exists only in memory. No recording or sound samples are saved or uploaded.

The five templates are spectral fingerprints of the original Cargo spawn, Oil Rig alarm/reset, Excavator start and Deep Sea opening clips. Only an allowlisted label and similarity score can be submitted. Events are visibly marked Possible/unverified, deduplicated for two minutes and never start trusted crate or Deep Sea timers. Replaying a cue in another program can trigger it; effects/music levels, mixing and audio devices affect recognition. Native tests recognize all five dry source clips and reject random noise. Actual recognition inside a running Rust session is not yet field-validated.

The separate monitor uses NAudio Core/Wasapi 2.2.1 (MIT, official NuGet packages); included notices travel with the installer. The source game audio is not bundled, only the numeric fingerprints. Link codes are short-lived, admin-issued and bound to the current Rust server/wipe; issuing another revokes the earlier code.

## Recent Steam players (r29)

Connect includes an optional 64-bit helper reading the local installed Rust steam_api64.dll through SteamAPI_InitFlat and ISteamFriends v017. Read-only GetCoplayFriend/Count, GetFriendCoplayGame/Time, RequestUserInformation and GetFriendPersonaName. Filters app 252490, exports up to 500 IDs/names to a user-selected JSON file; no automatic upload, no DLL redistribution, no game-memory access. Local real Steam query succeeded. Website imports the list in this browser session and lets members save selected Steam-ID profiles to a persistent shared watch list. Presence is unknown, no current-server association inferred. Imported names are client-reported; selected saved profiles try public Steam name enrichment. A2S aliases remain distinct.

## r30 direct Steam sync and reported presence

Direct sync uses a member-issued ten-minute random one-time code (hashed in memory, owner/server-bound, replacement revokes old code). Connect explicitly confirms the HTTPS destination before sending; redirects disabled. Invalid payload does not consume code. Synced lists remain per user; watch lists are shared team data. Search Steam names/IDs in recent profiles. Native GetFriendGamePlayed provides optional app/IP/game/query-port observations for known Steam IDs; observations are timestamped and must not be treated as a complete roster or proof of offline status. Steam visibility governs availability. Local native query with this method succeeded. No inference by alias similarity.

## r31 browser pairing and in-place updates

Primary Steam sync no longer needs OTPs. Native app starts a three-minute browser pairing request; signed-in member explicitly approves; polling secret is separate from browser request ID. Device tokens are hashed on the server, Windows DPAPI CurrentUser-protected locally, expire after 30 days and can be revoked from the website. Permissions rechecked on every use. A user-confirmed in-place updater downloads the authorized HTTPS package, verifies SHA-256, accepts only known flat files, stages replacements, closes matching installation processes gracefully and backs up old files. Settings and server-profile JSON are not replaced. This version is the last manual installation needed to obtain the updater; subsequent updates can use the app button. Native sandbox checks verify replacement, settings retention, backups and DPAPI round-trip. Browser pairing tested without OTP.

## r32 tracked Steam presence monitoring

Connect can monitor only the selected Steam watch IDs every 60 seconds while its window stays open. Native reads are serialized; monitor starts explicitly and stops on window close. Uploads update bounded observations without replacing the recent-player library. Steam persona status distinguishes online from offline/invisible; missing game info never proves server absence. Server matches require IP and query-port equality. Rust+ team is preferred when available; observations older than two minutes become unknown. Website refreshes watch statuses every 15 seconds. No Steam Web API key is required for local Connect monitoring; no automatic Discord alerts are enabled.

## r36 stable Connect builds and update checks

Connect packages are reused when all native/client/runtime/documentation/test inputs are unchanged and every cached archive/installer/checksum/version artifact still matches SHA-256. Changed native sources/checks or damaged artifacts force rebuild; ORP_FORCE_CONNECT_BUILD=1 bypasses reuse. The native payload embeds its input-derived build ID in runtime.json; connect-version.json stays server-side so older updater file whitelists remain compatible. The Update button checks the server build ID first and avoids download/reinstall when already current. Docker copies application files with node ownership directly, avoiding a full recursive chown on every image build. Web-only code changes no longer manufacture a new Connect version.
