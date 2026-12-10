# Änderungen

## 1.1.0
- **Umfragen:** `!poll`, `!vote`, `!pollend` sowie Tab „Umfragen“; Auto-Ende, sobald alle Online-Mitglieder abgestimmt haben
- **Clan:** Tab „Clan“ (Mitglieder, MOTD, Clan-Chat) und `!clan`
- **Spieler-Tracking:** `!track <Steam-ID>` / `!untrack`, Meldung im Chat bei Offline und Online (über BattleMetrics)
- **Weitere Commands:** `!alive`, `!stats`; Tag/Nacht-Meldung
- **Rundgang** mit Tipps & Tricks beim ersten Login (Button ❓)
- **Konto-Datei:** neues Programm `public/tools/rustplus-config.mjs` (eine Datei, keine Abhängigkeiten, Node 22) erzeugt `rustplus.config.json`; Download-Link im Admin-Bereich
- **Sprache:** englische Benutzeroberfläche ohne Sprachauswahl
- **Design:** neues, ruhiges Erscheinungsbild im Apple-Stil, automatisch hell/dunkel
- **Sicherheit & Betrieb:** Abhängigkeiten aktualisiert (u. a. body-parser, follow-redirects), Clan-Chat-Bremse, Begrenzung der Chat-Warteschlange, Updates der Weboberfläche greifen sofort (kein 1-Stunden-Cache mehr)
- **Behoben:** Kopfzeile zeigte „null“, solange der Bot-Name noch unbekannt war
