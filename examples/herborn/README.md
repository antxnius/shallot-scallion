# Herborn (Arbeitsstand)

Die Altstadt von Herborn als Vorführung für Scallion. Noch nicht fertig und nicht Teil
des Pakets.

- `welt/`: Bausätze und Bauwerke. `node welt/look.mjs stadt` baut die ganze Stadt nach
  `editor/public/hb/stadt.scallion`. Ansehen mit `npm run dev` und
  `?file=/hb/stadt.scallion`.
- `daten/`: Grundrisse, Höhen, Straßen und Adressen, zugeschnitten und vereinfacht aus
  den freien Geodaten der Hessischen Verwaltung für Bodenmanagement und Geoinformation
  (https://hvbg.hessen.de/open-data).
- `modelle/`: Quellen der Modelle für Blender.
- `werkzeug/`: Bilder machen, Modelle zusammenlegen, Oberflächen erzeugen. Die Werkzeuge
  brauchen `HERBORN_ARBEIT`, einen Arbeitsordner außerhalb des Repos.

Nicht im Repo, weil zu groß: `models/local/models.glb` und die Oberflächen in
`models/local/surfaces`. Einige davon stammen aus Aufnahmen von Poly Haven (CC0).
Ohne sie zeigt das Programm schlichte Formen.

Ladenschilder tragen erfundene Namen.
