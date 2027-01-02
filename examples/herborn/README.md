# Herborn (Arbeitsstand)

Ein kleines Herborn als Vorführung für Scallion: Marktplatz und Altstadt nach dem echten
Vorbild, dazu Rathaus, Hohe Schule, Kirche und Schloss hinter einer Stadtmauer. Draußen
liegen Felder, Obstwiesen, ein Hof und ein Teich, ringsum schließt Wald die Sicht ab. Die
drei Landstraßen enden im Wald auf Lichtungen: Holzplatz, Waldhütte, Rastplatz. Mauer
und Umland sind frei gestaltet. Noch nicht fertig und nicht Teil des Pakets.

Alles steht auf flachem Boden und bleibt unter den normalen Grenzen des Programms. Linien
und Flächen haben wenige Punkte, damit man sie im Programm von Hand ändern kann.

- `welt/`: Bausätze und Bauwerke. `node welt/look.mjs stadt` baut die Stadt nach
  `editor/public/hb/stadt.scallion` und nennt die Zahlen neben den Grenzen. Ansehen mit
  `npm run dev` und `?file=/hb/stadt.scallion`.
  - `stadt.mjs` fügt alles zusammen: `markt.mjs`, `rathaus.mjs`, `schule.mjs`, `kirche.mjs`,
    `schloss.mjs`, `mauer.mjs` (Mauer, Tore, Pflaster), `gaerten.mjs` (Gärten und Höfe hinter
    den Häusern) und `umland.mjs`. `gruen.mjs` hat die Bausätze für Wald, Beete, Wiesen und
    Gräber, `anlegen.mjs` kurze Helfer zum Hinstellen.
  - `strassen-linien.json`: alle Straßen und Wege als Mittellinie mit Breite. Gezeigt werden
    sie vorerst mit dem Bausatz `park-path`, innerhalb der Mauer ist das Pflaster die Straße.
  - Prüfen: `collide.mjs stadt 0.08`, `overlap.mjs stadt 0.005`,
    `gang-ost-overlap.mjs stadt 0.03` und `baum-stoss.mjs` melden, was ineinander steht.
- `daten/`: Grundrisse, Höhen, Straßen und Adressen, zugeschnitten und vereinfacht aus
  den freien Geodaten der Hessischen Verwaltung für Bodenmanagement und Geoinformation
  (https://hvbg.hessen.de/open-data).
- `modelle/`: Quellen der Modelle für Blender.
- `werkzeug/`: Bilder machen, Modelle zusammenlegen, Oberflächen erzeugen. Die Werkzeuge
  brauchen `HERBORN_ARBEIT`, einen Arbeitsordner außerhalb des Repos. Für Bilder nennt
  `HERBORN_BILDER` den Zielordner und `HERBORN_PORT` den Port des laufenden Programms.

Nicht im Repo, weil zu groß: `models/local/models.glb` und die Oberflächen in
`models/local/surfaces`. Einige davon stammen aus Aufnahmen von Poly Haven (CC0).
Ohne sie zeigt das Programm schlichte Formen.

Ladenschilder tragen erfundene Namen.
