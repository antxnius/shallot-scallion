<!-- SPDX-License-Identifier: LicenseRef-MITNC-1.1 -->
<!-- Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE -->

[English](README.md) | Deutsch

# Scallion für Shallot

**Zäune, Mauern und Häuser für dein Spiel, nach deinen Maßen. Ohne Modellieren.**
Bau selbst mit der Maus, oder lass deine KI bauen.

Zieh eine Linie, und es entsteht ein Zaun, eine Mauer oder ein Weg. Zieh ein Rechteck, und es
entsteht Pflaster, ein Acker oder ein Wald. Scallion ist ein Editor im Browser und eine
TypeScript-Bibliothek, die Bauwerke für Spiele nach Regeln aus vielen kleinen Teilen zusammensetzt.

Gemacht für die Engine [Shallot](https://github.com/dylanebert/shallot), geht aber auch ohne sie.
Inoffiziell: Das Projekt gehört nicht zu Shallot und wird von dort nicht unterstützt.

![Der Editor mit dem Beispielhof](https://raw.githubusercontent.com/antxnius/shallot-scallion/main/docs/images/yard.png)

## Für wen ist das?

Für alle, die Spiele machen und Zäune, Häuser und Höfe **nach eigenen Maßen** brauchen, ohne erst Modellieren zu
lernen. Warum nicht einfach Blender?

- Du sagst, wie lang, wie hoch und wo die Tür hinkommt. Scallion setzt die Teile.
- Später leicht zu ändern: Verschieb eine Ecke oder eine Tür, und alles drumherum wird neu gebaut.
- Alles passt im Stil zusammen und teilt sich eine Textur.
- Es kann auch im laufenden Spiel bauen. So können Spieler eigene Zäune ziehen.

Für ein einzelnes besonderes Stück, etwa eine Statue oder ein Schiff, bleibt Blender das bessere Werkzeug. Fertige
Häuser bringt Scallion nicht mit, und alle Bausätze sehen mittelalterlich aus.

Du kannst selbst mit der Maus bauen oder eine KI [ohne Fenster](#mit-einer-ki-bauen) bauen lassen. Beide benutzen
dieselben Dateien.

## Was es kann

- **28 Bausätze**, von Trampelpfad bis Satteldach. Sie sehen mittelalterlich aus, sind aber nicht
  historisch geprüft.
- **Länger heißt mehr Teile.** Teile werden nur in den Grenzen gestreckt, die der Bausatz erlaubt.
- **Gleiche Eingabe, gleiches Ergebnis.** Im Mehrspieler werden nur Bausatz, Form, Einstellungen und
  Startzahl verschickt.
- **Eigene Bausätze** entstehen in der Werkstatt des Editors, ohne Programmcode.
- **Export** als GLB, OBJ, JSON und CSV, dazu Anbindungen für three.js und
  [Shallot](https://github.com/dylanebert/shallot).

## Starten

[Node.js](https://nodejs.org) ab Version 24 installieren.

- **Windows:** Doppelklick auf `Scallion starten.cmd`
- **Sonst:** `npm install`, dann `npm run dev`

Im Menü „Ansicht“ wählst du zwischen „Spielstil“ mit den Modellen aus Blender und „Schlicht“ mit
einfachen, berechneten Formen.

Projekte bleiben im Browser, bis du sie als Datei speicherst oder als Link teilst. Hochgeladen wird
nichts.

## Als Programm für Windows

Denselben Editor gibt es auch als kleines Programm mit eigenem Fenster, für Windows 10 und 11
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
Informationen“ und „Trotzdem ausführen“. Sonst starte den Editor im Browser aus dem
Quelltext, wie oben beschrieben. Er kann dasselbe, du brauchst dafür aber Node.js.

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

MIT + No Capture License (MITNC-1.1), siehe [LICENSE](LICENSE). Der Quelltext ist offen einsehbar, es
ist aber keine Open-Source-Lizenz im Sinne der OSI: Sie schließt bestimmte KI-Firmen aus und behält
sich Text- und Data-Mining vor.
