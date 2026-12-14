<p align="center">
  <img src="docs/assets/banner.svg" alt="OpenRustPlus – selbst gehostete Rust+ Companion-Webapp: Live-Karte, Heatmaps, Smart-Geräte, Kameras, Chat-Bot und Discord-Benachrichtigungen" width="100%">
</p>

<p align="center"><a href="#funktionen">Funktionen</a> · <a href="#installation-auf-proxmox">Installation</a> · <a href="#rust-server-koppeln-einmalig">Server koppeln</a> · <a href="#grenzen">Grenzen</a> · <a href="#lizenz-und-open-source">Lizenz</a></p>

Selbst gehostete **Rust+ Companion-Webapp** für dein Team: Live-Karte mit filterbarer Heatmap, Steuerung von Smart-Geräten, Chat-Bot mit einstellbarem Prefix (Standard `!`), Benachrichtigungen per Teamchat/Discord sowie gemeinsame Basis- und Schiffsbauer.

Die Anwendung ist eine eigene Neuentwicklung (Node.js) auf Basis der MIT-lizenzierten Bibliothek [`@liamcottle/rustplus.js`](https://github.com/liamcottle/rustplus.js). Sie enthält keinen Code aus dem GPL-Projekt *rustplus-desktop*.

## Programmablaufplan

Der folgende Plan zeigt den Anwendungsstart, das Server-Pairing, den Verbindungsaufbau mit Wiederverbindung und die laufende Verarbeitung von Webaktionen, Chatbefehlen und Spielereignissen.

![Programmablaufplan von OpenRustPlus](docs/diagrams/OpenRustPlus-Programmablaufplan.svg)

[Grafik öffnen](docs/diagrams/OpenRustPlus-Programmablaufplan.svg) · [Bearbeitbare Mermaid-Datei](docs/diagrams/OpenRustPlus-Programmablaufplan.mmd)

Die Darstellung ist vereinfacht: Ereignisse und Hintergrunddienste laufen asynchron; die eingezeichnete Schleife steht für die fortlaufende Ereignisverarbeitung.

## Funktionen

| Bereich | Was geht |
|---|---|
| **Karten-Overlay** | Modernes Glas-Design: Werkzeugleiste (Ebenen, Heatmap, Notiz), Zoom-Buttons, Koordinaten-Anzeige, Legende, Schalter und Filter-Chips |
| **Live-Karte** | Teammitglieder (Namen, AFK, tot), Cargo, Patrol Heli, Chinook, Kisten, Explosionen, Shops, Monumente, Raster (A0 …), Zoom/Pan, Folgen-Modus, Touch-Bedienung |
| **Heatmap** | an/aus, Filter nach Kategorie (Spieler-Aufenthalt, Tode, Cargo, Heli, Chinook, Kisten, Explosionen, Shop-Dichte), pro Spieler, Zeitraum (1 Std … ganzer Wipe), Radius, Intensität, Deckkraft, Farbschema. Daten werden pro Wipe gespeichert, alte Wipes archiviert (die letzten 3) |
| **Ressourcen-Heatmaps** | Spawn-Gebiete für Erz, Holz, Hanf, Pilze, Pflanzen, Tiere (Bären, Wölfe, Wildschweine, Tiger …), Schrotthaufen, Fahrzeuge u. a. – berechnet aus der `.map`-Datei deines Servers mit den Spawn-Regeln des Spiels. Mehrere Kategorien kombinierbar |
| **Shops** | Item-Namen und Icons, Suche „wer verkauft X“ / „wer nimmt X an“ (günstigste zuerst), Lagerbestand, Position auf der Karte, Chat-Commands `!buy` / `!sell` |
| **Kameras (CCTV)** | Live-Bild von CCTV, PTZ-Kameras und Auto-Turrets im Browser, Schwenken, Zoom, Schießen/Nachladen bei Turrets |
| **Bot-Konto** | Mehrere Rust+-Konten verwaltbar; der Bot kann über ein eigenes Konto laufen, Header zeigt, unter welchem Namen er schreibt; Berechtigungs-Check pro Gerät |
| **Smart-Geräte** | Switches schalten, Alarme anzeigen, Storage-Monitor-Upkeep, Gruppen („alle an/aus“), Position auf der Karte setzen, Chat-Name pro Gerät, Chat-Steuerung pro Gerät abschaltbar |
| **Chat-Bot** | Prefix im Admin-Bereich einstellbar (Default `!`), jeden Command einzeln abschaltbar, optional Schalten nur für Teamleader |
| **Benachrichtigungen** | Pro Ereignis wählbar: Teamchat und/oder Discord-Webhook (Cargo, Heli, Chinook, Kiste, Explosion, Tod, online/offline, Smart Alarm, Timer, Umfragen, Tag/Nacht-Wechsel). Alarm-Ton im Browser |
| **Umfragen** | Per Chat (`!poll Raid heute? \| Ja \| Nein`, abstimmen mit `!vote 1`) oder im Tab „Umfragen“. Standard 120 Sekunden (15–1800), 2–6 Antworten, ohne Antworten gibt es Ja/Nein. Endet automatisch, sobald alle online befindlichen Teammitglieder abgestimmt haben. Ergebnis im Teamchat, optional Discord |
| **Spieler-Tracking** | `!track <Steam-ID>` meldet im Teamchat, sobald der Spieler offline (und wieder online) geht, inklusive Online-Dauer. `!track` zeigt die Liste, `!untrack <Steam-ID oder Name>` beendet es. Bis zu 5 Spieler, Abfrage jede Minute. Die Rust+-Schnittstelle liefert nur Teammitglieder, deshalb kommen die Daten von BattleMetrics. Das funktioniert nur, wenn dein Server dort gelistet ist und der Spieler dort bekannt ist |
| **Clan** | Tab „Clan“: Mitglieder mit Rolle und Online-Status, MOTD, Clan-Chat lesen und schreiben. Das Bot-Konto muss im Spiel im Clan sein |
| **Darstellung** | Helles, dunkles oder systemabhängiges Theme. Oberfläche und Bot-Meldungen sind fest auf Englisch eingestellt. |
| **Rundgang** | Beim ersten Login startet ein kurzer Rundgang mit Tipps & Tricks. Über den Button ❓ im Kopfbereich lässt er sich jederzeit neu starten |
| **Team-Werkzeuge** | geteilte Karten-Notizen, Todesliste, Timer (`!timer`), Aktivitätslog |
| **Gemeinsame Baupläne** | Geteilte Basen und Schiffswerft, Referenzbilder, Live-Planänderungen, Benutzerrechte, gemeinsamer Steuerrad-Lock |
| **Mehrere Instanzen** | Optionaler Redis-Chat-Master: nur eine verbundene Instanz verarbeitet Chat-Commands und Spielereignis-Alarme; bei Shutdown oder Lease-Ablauf erfolgt die Übergabe automatisch |
| **Zugriff** | Login mit Rollen: `viewer` (ansehen), `member` (steuern), `admin` (alles) |

### Chat-Commands (Prefix einstellbar)

`!help` `!time` `!pop` `!wipe` `!team` `!pos <Name>` `!afk` `!events` `!cargo` `!heli` `!ch47` `!deaths` `!devices` `!on|!off|!toggle <Gerät|Gruppe>` `!status <Gerät>` `!upkeep` `!buy <Item>` `!sell <Item>` `!timer <Name> <Minuten>` `!timers` `!leader` `!prefix` `!poll [30s|2m] <Frage> | <Antwort> | <Antwort>` `!vote <Nr|Antwort>` `!pollend` `!track <Steam-ID>` `!untrack` `!clan` `!alive` `!stats`

Geräte werden über ihren Chat-Namen oder einen Teil davon angesprochen (`!on turrets` findet „Auto-Turrets“).

## Installation auf Proxmox

Empfohlen: ein **LXC-Container (Debian 12) mit Docker** oder eine kleine VM (2 vCPU, 1 GB RAM; für Kameras und den Karten-Upload ist das komfortabel).

1. LXC anlegen. Bei unprivilegiertem LXC unter *Optionen → Features* **Nesting** und **keyctl** aktivieren.
2. Docker installieren: `apt update && apt install -y docker.io docker-compose-plugin git`
3. Projektordner auf den Container kopieren (z. B. nach `/opt/openrustplus`) und dort:
   ```bash
   cp .env.example .env
   nano .env                  # ADMIN_PASSWORD setzen!
   docker compose up -d --build
   ```
4. Aufrufen: `http://<IP-des-Containers>:8080`, Login mit `ADMIN_USER` / `ADMIN_PASSWORD`.
   Ohne gesetztes Passwort steht ein zufälliges im Log: `docker logs openrustplus`.
5. **HTTPS:** Leg einen Reverse Proxy (Caddy, Nginx Proxy Manager, Traefik) davor, z. B. `rust.haschk.de → 8080`. WebSockets müssen durchgereicht werden. Setze danach `COOKIE_SECURE=1` in der `.env`.

Daten (Benutzer, Server, Heatmap, Einstellungen) liegen in `./data`. Backup = diesen Ordner sichern. Update: neue Dateien kopieren, `docker compose up -d --build`.

Im Admin-Bereich unter **Benachrichtigungen** kann ein Discord-Webhook gespeichert, getestet und entfernt werden. Die URL bleibt serverseitig; die Oberfläche zeigt nur den Einrichtungsstatus. Für jeden Ereignistyp lässt sich Discord unabhängig vom Teamchat aktivieren.

### Advanced Discord bot

Optional kann zusätzlich ein bidirektionaler Discord-Bot eingerichtet werden. Lege in Discord eine Application mit Bot an, installiere sie mit `applications.commands` im gewünschten Server und trage im Admin-Bereich **Advanced Discord Bot** Bot-Token, Application ID, Public Key und Guild ID ein. Als Interactions Endpoint URL wird `https://<dein-host>/api/discord/interactions` verwendet. Danach **Save & register slash commands** auswählen. Verfügbare Befehle: `/rust_status`, `/rust_events`, `/rust_devices`, `/rust_chat` und `/rust_switch`. Chat und Schalten sind standardmäßig auf Manage Server begrenzt; pro Befehl erlaubte Discord-Rollen lassen sich per Role ID setzen. Ein optionaler Alert Channel erhält aktivierte Ereignismeldungen über den Bot; ist er nicht konfiguriert, wird der bestehende Webhook verwendet. Der Bot-Token wird nie wieder an den Browser ausgegeben.

Die Base- und Ship-Builder können versionierte OpenRustPlus-JSON-Pläne importieren und exportieren. Zusätzlich kann der Base-Builder uMod- und Fortify-CopyPaste-JSON einlesen und im uMod-CopyPaste-Format ausgeben. Die Palette umfasst nun auch Locker, Repair Bench, Tesla Coil sowie Holz-, Stein- und Metallbarrikaden. Er bietet Mehrfachauswahl per Shift-Klick oder Auswahlrahmen, gruppiertes Verschieben, Kopieren/Einfügen und Löschen; jede Gruppenaktion lässt sich gemeinsam rückgängig machen. Er zeigt außerdem vanilla Baukosten, den geschätzten TC-Upkeep für 24 Stunden und eine näherungsweise, von verbundenen Fundamenten projizierte TC-Abdeckung. Die Werte berücksichtigen keine modifizierten Serverregeln; Türen und Deployables werden nicht bepreist, und die TC-Reichweite ersetzt keine Prüfung der echten Rust-Socket-Verbindungen. Der Import zeigt vor dem Ersetzen fehlende oder gerundete Teile an. Der Export verwendet eine 3-m-Raster-Näherung; teste die Datei auf einem Testserver, bevor du sie in einem Live-Build nutzt. Inventare, Kabel, Parent-Verbindungen und exakte Socket-Positionen bleiben nicht erhalten. Der Import setzt die Undo-Historie zurück und prüft die Bauteile serverseitig. Native Formate von RustPlusDesk und Builders Sanctuary fehlen noch.

Zum Ausprobieren ohne Rust-Server: `DEMO_MODE=1` in die `.env`.

### Gemeinsamer Chat-Master für mehrere Instanzen

Eine einzelne OpenRustPlus-Instanz verarbeitet Chat-Commands und Spielereignis-Alarme zentral. Für mehrere Instanzen kann ein gemeinsamer Redis-Lease genau eine aktive Instanz wählen. Setze auf jeder Instanz dieselbe `REDIS_URL` und `CHAT_CLUSTER_ID`; jede Instanz braucht einen eigenen Datenspeicher und muss mit demselben Rust-Server verbunden sein. Der Admin-Bereich zeigt an, welche Instanz gerade Master ist.

Für eine einzelne Compose-Installation kann der optionale Redis-Dienst mit dem `cluster`-Profil gestartet werden:

```bash
# In .env: REDIS_URL=redis://redis:6379 und CHAT_CLUSTER_ID=<gemeinsame Team-ID>
docker compose --profile cluster up -d --build
```

Für weitere App-Instanzen muss dieselbe Redis-URL erreichbar sein; jede Instanz benötigt eine eigene `.env` und ein eigenes Datenvolume. Ohne `REDIS_URL` bleibt der normale Einzelinstanzbetrieb aktiv. Redis sollte nur über ein privates Netzwerk erreichbar sein.

## Rust-Server koppeln (einmalig)

Rust+ meldet Server und Geräte über Googles Push-Dienst (FCM). Die Registrierung braucht einen Browser und geht deshalb **einmalig auf deinem PC**:

1. Auf dem PC (Node.js 22 oder neuer, Chrome oder Edge installiert): `rustplus-config.mjs` herunterladen (Link unter **Admin → Rust+-Konten → Konto hinzufügen** oder aus `public/tools/`) und starten: `node rustplus-config.mjs`
   → Dein Browser öffnet sich, bei Steam anmelden. Es entsteht `rustplus.config.json`.
2. In OpenRustPlus als Admin: **Admin → Rust+-Konten → Konto hinzufügen**, Inhalt der Datei einfügen.
3. Im Spiel: *Escape-Menü → Rust+ → Server koppeln* (und danach Smart-Geräte koppeln). Server und Geräte erscheinen automatisch.

Statt die JSON-Datei manuell einzufügen, kannst du in **Admin → Rust+-Konten** einen fünf Minuten gültigen Einmal-Code erstellen und das Programm mit `node rustplus-config.mjs --app https://deine-app.example` starten. Das Programm fragt den Code interaktiv im Terminal ab, damit er nicht in der Shell-History oder Prozessliste landet. Das Konto wird nach dem Steam-Login direkt angelegt; die Konfigurationsdatei wird dabei nicht lokal gespeichert. Der Direktimport benötigt HTTPS (außer bei localhost). Der Code ist nur einmal verwendbar.

Alternativ lässt sich ein Server manuell mit IP, App-Port, Steam-ID und Player-Token eintragen.

### Eigenes Bot-Konto (empfohlen)

Der Bot schreibt im Teamchat unter dem Namen des Kontos, mit dem er verbunden ist. Damit Antworten nicht unter deinem Namen erscheinen:

1. Nimm ein zweites Steam-Konto, das **Rust besitzt** und **im Team** ist (Teamchat und Teamdaten sieht nur, wer im Team ist).
2. Führe `node rustplus-config.mjs` aus und melde dich im geöffneten Browser mit diesem Konto an. Das Programm nutzt jedes Mal ein frisches, temporäres Browserprofil, du bist also nicht mit deinem Hauptkonto angemeldet.
3. Füge die Datei unter **Admin → Rust+-Konten → Konto hinzufügen** ein, Bezeichnung z. B. „Bot“.
4. Koppel den Server im Spiel mit diesem Konto. Er erscheint unter **Admin → Server** mit dem Konto-Namen, dort „Verbinden“ wählen.

Im Kopf der Seite steht dann „Bot sendet als …“. Mehrere Konten laufen parallel als Pairing-Listener; verbunden ist immer eines.

**Geräte-Berechtigung:** Steuern kann der Bot nur Geräte, die das verbundene Konto erreicht. Pro Gerät gibt es **✔ Prüfen** (Gerät → Bearbeiten). Meldet es „nicht erreichbar“, ist das Konto meist nicht am Turm/Schloss/TC autorisiert oder das Gerät wurde zerstört. Geräte, die du mit deinem Hauptkonto gekoppelt hast, musst du für das Bot-Konto im Spiel erneut koppeln.

## Ressourcen-Heatmaps einrichten

Die Rust+-Schnittstelle liefert keine Ressourcen-Positionen. OpenRustPlus berechnet deshalb, **wo etwas spawnen kann**, aus der Karten-Datei (`.map`) des Servers.

Das Live-Kartenbild und die Monument-Positionen werden beim Verbinden direkt über Rust+ vom gekoppelten Server geladen. Ein RustMaps-API-Key wird nur für die separate `.map`-Datei benötigt, aus der die Ressourcen-Spawn-Heatmaps berechnet werden.

### Automatisch über RustMaps (empfohlen)
1. Auf rustmaps.com ein Konto anlegen und im Dashboard einen **API-Key** erzeugen.
2. In OpenRustPlus: **Admin → Karte automatisch von RustMaps**, Key eintragen, „Speichern & jetzt laden“.
3. Danach lädt die App die Karte bei jedem Verbinden selbst, wenn sie fehlt oder sich der Seed geändert hat (neuer Wipe). Seed und Größe liefert der Rust-Server.

Ablauf im Hintergrund: Die App fragt bei RustMaps die Karte zu Seed und Größe ab. Gibt es sie dort noch nicht, fordert sie die Erzeugung an und wartet bis zu 15 Minuten. Den Fortschritt siehst du im Heatmap-Panel und im Admin-Bereich. Nach einem Fehler versucht die App es für denselben Seed erst nach einer Stunde wieder; „Speichern & jetzt laden“ startet sofort einen neuen Versuch.

Wichtig:
- Funktioniert nur bei **Prozedural-Karten**. Bei eigenen Karten („Custom Map“) die Datei von Hand hochladen.
- Ob der Download der `.map`-Datei und die Erzeugung neuer Karten in deinem RustMaps-Tarif enthalten sind, legt RustMaps fest. Fehlermeldungen von dort erscheinen im Admin-Bereich.
- RustMaps ist ein Drittdienst, es gelten dessen Nutzungsbedingungen. Der Key liegt nur auf deinem Server (in `settings.json`) und wird nie an den Browser gesendet.
- Die Anbindung folgt der öffentlichen RustMaps-API (v4). Sie wurde gegen einen Nachbau der API getestet, nicht gegen den echten Dienst.

### Von Hand
1. Tritt dem Server im Spiel einmal bei. Die Karte liegt danach im Rust-Ordner `maps` (Steam → Rust → Verwalten → Lokale Dateien durchsuchen), Name `proceduralmap.<Größe>.<Seed>.<Version>.map`.
2. Mit dem Server verbunden: **Admin → Karten-Datei von Hand hochladen**. Die Größe muss zur Server-Karte passen, sonst wird die Datei abgelehnt.

### Hinweise
Die Ergebnisse zeigen Spawn-Möglichkeiten (Spielregeln × Biom, Boden, Topologie), **keine aktuell stehenden Nodes oder Tiere**. Der Upload braucht kurzzeitig etwas RAM (1 GB reichen). Steht ein Reverse Proxy davor, muss er große Uploads erlauben (Nginx: `client_max_body_size 200m;`, Caddy braucht nichts).

## Shops

Der Tab **Shops** nutzt eine mitgelieferte Item-Liste (Namen, Icons werden von rustlabs.com geladen und lokal gespeichert). Kennt die Liste ein neues Item noch nicht, steht „Item <ID>“; **Admin → Item-Namen → Liste aktualisieren** lädt die aktuelle Community-Liste. Die Item-Liste ist englisch.

## Kameras

Im Tab **Kameras** die Kamera-ID eintragen, wie sie im Spiel an der Computer-Station steht (z. B. `DOME1`, `OILRIG1` oder dein eigener CCTV-Name). Der Rust-Server erlaubt **eine Kamera gleichzeitig** pro Verbindung. Das Bild wird auf dem Server gerendert, das kostet etwas CPU (ein Kern reicht für eine Kamera). Ansehen und Steuern erfordert mindestens die Rolle `member`.

## Grenzen

- Ressourcen-Heatmaps sind Spawn-Wahrscheinlichkeiten, keine Live-Positionen (siehe oben). Eigene Karten ohne Prozedural-Daten (Custom-Maps ohne Biom-/Splat-Ebenen) werden abgelehnt.
- Ein Rust-Server erlaubt je Verbindung nur eine Kamera, und das Kamera-Bild ist klein und ruckelig (Vorgabe der Schnittstelle).
- Facepunch ändert die Rust+-Schnittstelle gelegentlich. Events werden aus Kartenmarkern erkannt, die der Server liefert.
- Die Bibliothek `rustplus.js` 2.5.0 wird seit 2024 nicht mehr aktualisiert.
- Der Bot kann nur Geräte steuern, die das verbundene Konto erreicht (siehe Bot-Konto).

Drittanbieter-Hinweise: siehe `THIRD_PARTY_NOTICES.md`.

### Das Programm `rustplus-config.mjs`

Eine einzelne Datei (ca. 17 KB) ohne Abhängigkeiten, nur Node.js 22 oder neuer. Es ersetzt `npx @liamcottle/rustplus.js fcm-register` und braucht dafür nichts zu installieren.

```
node rustplus-config.mjs                 # schreibt rustplus.config.json in den aktuellen Ordner
node rustplus-config.mjs --out bot.json  # anderer Dateiname
node rustplus-config.mjs --force         # vorhandene Datei überschreiben
```

Ablauf: Registrierung bei Google (FCM) → Expo-Token → Steam-Login im Browser → Anmeldung bei Rust+ → Datei schreiben (nur für den Besitzer lesbar). Der Browser wird per DevTools-Schnittstelle nur lokal gesteuert, mit frischem Profil und **ohne** abgeschaltete Browser-Sicherheit. Chrome oder Edge werden automatisch gefunden, sonst `CHROME_PATH` setzen. Die erzeugte Datei enthält Zugangsdaten: nicht weitergeben und nach dem Import löschen.

Falls das Programm einmal scheitert (Google oder Facepunch können ihre Schnittstellen ändern), funktioniert weiterhin das Originalwerkzeug: `npx @liamcottle/rustplus.js fcm-register`. Die Datei hat dasselbe Format.

## Steam account linking and builder invitations

Set `PUBLIC_URL` to the HTTPS origin of your installation, then open **Account → Link Steam account**. Steam verifies ownership of the ID; no Steam password is stored in OpenRustPlus. Local HTTP previews at `localhost` and `127.0.0.1` work without this setting.

Base and ship owners can choose **Invite by Steam ID** to invite an existing user who has linked Steam and holds the `member` role. The recipient accepts under **Account → Builder invitations**. Invitations expire after seven days and can be declined or canceled. See [the parity and setup notes](docs/premium-feature-parity.md#steam-linking-and-builder-invitations) for the current limits and verification status.

For the optional Steam friends picker, add a user Web API key under **Admin → Steam friends**, or set `STEAM_WEB_API_KEY` in the environment. After linking Steam, choose **Load Steam friends** in a builder's invitation dialog. It shows friends who have verified accounts on this installation. Private lists and unavailable APIs fall back to manual Steam ID entry; the API key stays on the server.

## Team leaderboard statistics
The Team Stats tab and !stats [name] [lifetime] use the public RustForNoobs Monthly Quad EU leaderboard, queried by team Steam64 IDs. The isolated stats service has no published host port or application-data volume, a read-only root filesystem, resource limits, and only visits rustfornoobs.com. Results are cached for 10 minutes; unknown players stay unavailable, never inferred as zero. !deaths retains ORP's own observed-death count. The collector uses the public interactive page; changes to that page can temporarily make collection unavailable. This is not a Rust+ PvP API. Other Rust servers do not inherit RFN statistics.

### Firebase client configuration

The account-registration helper requires `RUSTPLUS_FIREBASE_API_KEY` in its process environment. Supply the client key associated with the Rust companion Firebase project through your local secret manager; an arbitrary key from another Google project will not work. The repository no longer embeds that value. Do not put keys in commits, screenshots or shell history. Existing imported accounts do not require re-registration. Rebuild downloadable Connect packages after updating the helper.

Removing a value from the latest source does not erase earlier commits or close GitHub secret-scanning alerts. Only the key owner can restrict or revoke the original key.

## Lizenz und Open Source

Der eigene OpenRustPlus-Quellcode steht unter der [MIT-Lizenz](LICENSE). Abhängigkeiten, Schriften und Spielgrafiken behalten ihre jeweiligen Lizenzen und Rechte; siehe [Drittanbieter-Hinweise](THIRD_PARTY_NOTICES.md). Die MIT-Lizenz erteilt keine Rechte an den Rust-Spielgrafiken von Facepunch Studios. OpenRustPlus ist ein unabhängiges Community-Projekt und keine offizielle Anwendung von Facepunch Studios.

Dieses Repository enthält Quellcode, Tests und Konfigurationsvorlagen. Persönliche Rust+-Konten, Zugangsdaten, Datenbanken und Laufzeitdaten gehören nicht ins Repository. Windows-Connect-Installer werden aus den Quellen erstellt; vorgefertigte Installer sind in diesem Quellstand nicht enthalten.
