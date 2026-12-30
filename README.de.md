<!-- SPDX-License-Identifier: LicenseRef-MITNC-1.1 -->
<!-- Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE -->

[English](README.md) | Deutsch

# Scallion für Shallot

Zieh eine Linie, und es entsteht ein Zaun, eine Mauer oder ein Weg. Zieh ein Rechteck, und es
entsteht Pflaster, ein Acker oder ein Wald. Scallion ist ein Editor im Browser und eine
TypeScript-Bibliothek, die Bauwerke für Spiele nach Regeln aus vielen kleinen Teilen zusammensetzt.

Gemacht für die Engine [Shallot](https://github.com/dylanebert/shallot), geht aber auch ohne sie.
Inoffiziell: Das Projekt gehört nicht zu Shallot und wird von dort nicht unterstützt.

![Der Editor mit dem Beispielhof](docs/images/yard.png)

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

Projekte bleiben im Browser, bis du sie als Datei speicherst oder als Link teilst. Hochgeladen wird
nichts.

Alles Weitere, auch zur Bibliothek und Kommandozeile, steht in der [englischen Anleitung](README.md).

## Lizenz

MIT + No Capture License (MITNC-1.1), siehe [LICENSE](LICENSE). Der Quelltext ist offen einsehbar, es
ist aber keine Open-Source-Lizenz im Sinne der OSI: Sie schließt bestimmte KI-Firmen aus und behält
sich Text- und Data-Mining vor.
