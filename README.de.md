<!-- SPDX-License-Identifier: LicenseRef-MITNC-1.1 -->
<!-- Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE -->

[English](README.md) | Deutsch

# Scallion für Shallot

Ein Procedural Building Tool für Zäune, Mauern, Wege und Häuser, gemacht für [Shallot](https://github.com/dylanebert/shallot).
Geht auch ohne Shallot, zum Beispiel mit three.js.

![Scallion mit dem Beispielhof](https://raw.githubusercontent.com/antxnius/shallot-scallion/main/docs/images/yard.png)

Man zeichnet mit der Maus eine Linie oder ein Rechteck, und Scallion setzt dort den Zaun, die Mauer oder das Pflaster aus
vielen kleinen Teilen zusammen. Wer sein Spiel mit einer KI macht, kann auch [die KI bauen lassen](#mit-einer-ki-bauen).
Die Dateien sind in beiden Fällen dieselben.

Scallion ist kostenlos, auch für Spiele, die man verkauft. Es ist noch früh in der Entwicklung, und der ganze Code ist
mit KI-Tools geschrieben. Das Projekt ist inoffiziell, es gehört nicht zu Shallot und wird von dort nicht unterstützt.

## Wofür man es braucht

Scallion ist für Leute, die ein Spiel machen und Zäune, Häuser oder Höfe in bestimmten Maßen brauchen, sie aber nicht
selbst in Blender bauen wollen. Man gibt an, wie lang und wie hoch etwas wird und wo die Tür hinkommt. Wenn man später
eine Ecke oder eine Tür verschiebt, baut Scallion das Stück neu. Das geht auch im laufenden Spiel, zum Beispiel wenn
Spieler eigene Zäune ziehen sollen.

Für einzelne besondere Sachen wie eine Statue oder ein Schiff nimmt man besser Blender. Fertige Häuser sind nicht dabei,
und bisher sehen alle Bausätze mittelalterlich aus.

## Was drin ist

- 29 Bausätze, vom Trampelpfad über Straßen mit Gehweg, die sich von selbst verbinden, bis zum Satteldach. Ob sie historisch stimmen, hat niemand geprüft.
- Wird ein Zaun länger, kommen Teile dazu. Gestreckt werden sie nur so weit, wie der Bausatz es erlaubt.
- Aus denselben Angaben entsteht immer dasselbe Bauwerk. In einem Mehrspieler-Spiel muss man deshalb nur Bausatz, Form,
  Einstellungen und Startzahl verschicken.
- Eigene Bausätze macht man in der Werkstatt, ohne zu programmieren.
- Export als GLB, OBJ, JSON und CSV, dazu Anbindungen für three.js und Shallot, jeweils mit
  [Beispiel](https://github.com/antxnius/shallot-scallion/tree/main/examples) und Anleitung auf Englisch ([Shallot](skills/scallion/references/shallot.md),
  [three.js](skills/scallion/references/three.md)).

## Starten

[Node.js](https://nodejs.org) ab Version 24 installieren.

- **Windows:** Doppelklick auf `Scallion starten.cmd`
- **Sonst:** `npm install`, dann `npm run dev`

Im Menü „Ansicht“ wählst du zwischen „Spielstil“ mit den Modellen aus Blender und „Schlicht“ mit
einfachen, berechneten Formen.

Projekte bleiben im Browser, bis du sie als Datei speicherst oder als Link teilst. Hochgeladen wird
nichts.

## Als Programm für Windows

Scallion gibt es auch als kleines Programm mit eigenem Fenster, für Windows 10 und 11
(64 Bit). Es öffnet und sichert `.scallion`-Dateien direkt und braucht kein Internet. Du
findest es bei der [neuesten Version](https://github.com/antxnius/shallot-scallion/releases/latest):

- `Scallion_…_x64-setup.exe` richtet das Programm für dein Benutzerkonto ein. Danach öffnet ein
  Doppelklick deine `.scallion`-Dateien.
- `Scallion_…_x64-portable.exe` läuft ohne Installation. Es braucht WebView2 von Microsoft, das auf
  den meisten Windows-Rechnern schon da ist. Die Setup-Datei holt es, falls es fehlt.
  Einstellungen und die automatische Kopie deines Projekts bleiben im Windows-Profil dieses Rechners,
  in den Ordnern `io.github.antxnius.scallion` unter `%APPDATA%` und `%LOCALAPPDATA%`. Mitnehmen
  kannst du nur, was du als Datei gesichert hast.

**Beim ersten Start warnt Windows wahrscheinlich** („Der Computer wurde durch Windows geschützt“). Die
Dateien sind nicht signiert, weil ein Zertifikat jedes Jahr Geld kostet. Windows weiß deshalb nicht,
von wem sie stammen. Die Warnung heißt nicht, dass etwas gefunden wurde, sie beweist aber auch nicht
das Gegenteil. Lade nur von der Seite oben und vergleiche die Prüfsumme mit `SHA256SUMS.txt`
(`Get-FileHash <Datei>` in der PowerShell). Stimmt sie und vertraust du dem Projekt, wähle „Weitere
Informationen“ und „Trotzdem ausführen“. Sonst starte Scallion im Browser aus dem
Quelltext, wie oben beschrieben. Das kann dasselbe, du brauchst dafür aber Node.js.

Zum Selberbauen brauchst du Node.js 24, [Rust](https://rustup.rs) und die C++-Werkzeuge von Visual Studio
(„Desktopentwicklung mit C++“). Dann `npm install` und `npm run desktop:build`; die Dateien liegen
danach in `dist/release`. Bricht der Bau in einem sehr tiefen Ordner mit Dateifehlern ab, setze
`CARGO_TARGET_DIR` auf einen kurzen Pfad.

## Mit einer KI bauen

Machst du dein Spiel zusammen mit einer KI, kann sie Scallion ohne Fenster benutzen: Sie schreibt eine
`.scallion`-Datei, bekommt jeden Fehler genannt, sieht sich ein Bild vom Ergebnis an und bessert nach. Dieselbe Datei
kannst du im Programm öffnen und von Hand weiterbauen.

![Ein Hof von vier Seiten, gezeichnet ohne Oberfläche, mit den Nummern der Bauwerke](https://raw.githubusercontent.com/antxnius/shallot-scallion/main/docs/images/preview.png)

Das Paket gibt es **noch nicht auf npm**. Bis dahin baust du es selbst, mit Node.js ab Version 24:

```sh
git clone https://github.com/antxnius/shallot-scallion.git
cd shallot-scallion
npm install
npm run build
npm pack                 # schreibt antxnius-scallion-<Version>.tgz
```

Danach im Ordner deines Spiels, mit der Version, die du bekommen hast:

```sh
npm install ../shallot-scallion/antxnius-scallion-0.0.6.tgz
npx --no-install scallion setup            # zeigt eine kurze Notiz für KI-Agenten
npx --no-install scallion setup --write    # schreibt sie in die AGENTS.md deines Spiels, --remove nimmt sie wieder heraus
```

Jetzt kannst du einfach sagen, was du willst, zum Beispiel „Bau ein Fachwerkhaus, 8 mal 5 Meter, mit einem Zaun
drumherum“. Die Anleitung dafür findet die KI mit `npx --no-install scallion --skill`. `--no-install` verhindert, dass `npx` ein fremdes
Paket mit demselben Namen herunterlädt.

Die [Lizenz](LICENSE) schließt bestimmte KI-Firmen aus. Abschnitt 2(d) erlaubt aber unabhängigen Nutzern, die nicht
selbst ausgeschlossen sind, Scallion für eigene Zwecke an KI-Dienste zu schicken.

Alles Weitere, auch zur Bibliothek und Kommandozeile, steht in der [englischen Anleitung](README.md).

## Lizenz

MIT + No Capture License (MITNC-1.1), siehe [LICENSE](LICENSE). Man darf Scallion kostenlos benutzen, ändern und
weitergeben, der Lizenztext muss dabei bleiben. Der Quelltext ist für alle einsehbar. Open Source im Sinne der OSI ist das
aber nicht, weil die Lizenz bestimmte KI-Firmen ausschließt und sich Text- und Data-Mining vorbehält.
