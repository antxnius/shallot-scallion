<!-- SPDX-License-Identifier: LicenseRef-MITNC-1.1 -->
<!-- Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE -->

# Versionen

MAJOR.MINOR.PATCH. Die vorderen Stellen steigen nur an großen, geplanten Meilensteinen.
Commit-Titel: `vX.Y.Z Name`, Buchhaltung ohne Nummer.

| Version | Name | Datum | Inhalt |
|---|---|---|---|
| 0.0.6 | Ohne Oberfläche | 01.01.2027 | Scallion lässt sich jetzt auch ganz ohne Fenster benutzen, zum Beispiel von einer KI: Der Befehl `scallion` liest dieselben `.scallion`-Dateien wie das Programm, nennt jede falsche Angabe mit dem Namen des Bauwerks, warnt vor abgeschnittenen oder zu engen Türen und Fenstern und zeigt das Ergebnis als Bild von vier Seiten. Dazu eine Anleitung (`scallion --skill`) und `scallion setup`. Shallot-Spiele laden die Datei direkt, mit festen Wänden. Für three.js gibt es jetzt auch eine Anleitung und ein Beispiel. Im Programm setzt sich das Dach selbst passend auf die Wände, und überall gilt dieselbe Regel, welche Bodenfläche oben liegt. Der Flechtzaun ist neu geflochten, ohne Lücken. Häuser in ummauerten Höfen stehen auch am Hang richtig. Das Paket ist ohne Programm und Bilder viel kleiner und wird nach jedem Bau geprüft |
| 0.0.5 | Zum Herunterladen | 01.01.2027 | Das Windows-Programm gibt es fertig zum Herunterladen. Dafür gehärtet: Projektdateien mit riesigen Teilen oder Flächen legen Scallion nicht mehr lahm, ein Doppelklick auf die schon offene Datei holt nicht mehr den alten Stand zurück, gesicherte Projekte werden beim Start wiedererkannt, eigene Bausätze ohne Bauwerk bleiben unter „Frühere Projekte“ erhalten, ein laufender Export wird vor dem Schließen fertig, und das Fenster passt auf kleine Bildschirme |
| 0.0.4 | Neue Teile | 30.12.2026 | Viele Teile gibt es jetzt als Modelle aus Blender (Zäune, Steine, Hausteile, Pflanzen, Waren, Karren) mit einer gemeinsamen Textur, auch im Export und in den Anbindungen. Im Menü „Ansicht“ lässt sich auf die schlichten Formen umschalten |
| 0.0.3 | Eigenes Fenster | 30.12.2026 | Scallion gibt es jetzt auch als kleines Windows-Programm (Hülle in Rust mit Tauri, der Editor bleibt TypeScript), mit eigenen `.scallion`-Dateien. Die Kamera gleitet, große Projekte werden gebündelt gezeichnet. Die Browser-Version bleibt |
| 0.0.2 | Scallion | 30.12.2026 | Das Werkzeug heißt jetzt Scallion (vorher Bausatz), das Repo `shallot-scallion`. „Bausatz“ bleibt das Wort für die einzelnen Vorlagen |
| 0.0.1 | Erster Zaun | 30.12.2026 | Kern, 28 Bausätze, Editor (Deutsch und Englisch), Export, Kommandozeile, Anbindung an three.js und Shallot |
