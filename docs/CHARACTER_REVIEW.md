# 3D-Charaktervergleich

Die Art Direction basiert auf den ursprünglichen 2D-Zeichenfunktionen in [index.html, Stand 4f0e991](https://github.com/Nandin555/Backugodwars/blob/4f0e991/index.html): `drawCharBaseOld`, `drawBasile`, `drawSahur`, `drawNewBoss` und `drawHagrid`. Diese Funktionen sind auch im vorherigen 3D-Stand unverändert erhalten. Die Bilder links wurden direkt aus der historischen Zeichenlogik mit festem Zeitpunkt gerendert; rechts stehen drei Ansichten der **tatsächlichen neuen Three.js-Meshes**, offline unter neutraler Studiobeleuchtung gerendert. Die Beleuchtung entspricht nicht exakt der Kampfarena. Die Grössen wurden für die Vergleichsbilder normalisiert, damit auch Basile und alle Bossfiguren gut beurteilt werden können.

[Vergleich 1 – Backu bis Mischa (2D, vorne, seitlich, hinten)](character-review-1.jpg)

[Vergleich 2 – Goonmil bis Hagrid (2D, vorne, seitlich, hinten)](character-review-2.jpg)

| Figur | Referenzmerkmale im Modell |
|---|---|
| Backu | Schwarze Jacke, Reissverschluss, Rucksack und Träger, dunkler kurzer Haaransatz, schmale Augen |
| Goldener Backu | Goldene Haut, Haare, Schuhe und modellierter Oberkörper ohne Reissverschluss |
| Lorenzo | Dunkelbraune Locken, grauer Hoodie, dunkle Jacke, dunkle Schuhe |
| Wojciech | Braune strukturierte Haare, Sommersprossen, blaue Jacke mit hellem Verschluss |
| Hussein | Dunkle Locken, runde schwarze Brille, dunkle Jacke mit hellbraunen Frontpartien und weissem Hemd; blaues Outfit im Speed-Modus |
| Timo | Hellbraune Haare, weisses Shirt, graue Hose, Baguette im Vorschau-/Spezialzustand |
| Mischa | Dunkelbrauner asymmetrischer Seitensweep statt der früheren Helmform, gesteppte schwarze Jacke und Umhängetasche |
| Goonmil | Blond, dunkle runde Brille, grauer Hoodie mit Kapuze und Bauchtasche, hellblaue Hose |
| Basile | Schmale längliche Gesichtsform, dunkles kurzes Haar, dunkle Jacke, brauner Reissverschluss; die zwei bestehenden Klon-Paletten werden unterstützt, wenn `cloneStyle` im Renderzustand vorhanden ist |
| Schulleitung Sahur | Langer schmaler Holzrumpf mit Maserung, dünne Gliedmassen, Holz-Accessoire |
| Michelus | Silbernes Haar und Bart, helle runde Brille, braunes Sakko, weisses Hemd |
| Meienberger | Kurzes grau meliertes Haar, kurzer Bart, breite dunkle Jacke und schmale Beine |
| Siegenthaler | Kahler Oberkopf, kurze seitliche Haare, runde dunkle Brille, helle Jacke mit dunklem Einsatz |
| Hagrid | Dunkles Haar mit silberner Krone, langer dunkler Bart, eckige Brille und breite schwarze Kleidung |

Die Charaktere werden prozedural modelliert, nicht aus vorgefertigten kommerziellen Spielfiguren übernommen. Die Modelle werden im Kampf, in der Charakterauswahl, im Shop und in der Bossgalerie über dieselbe Fabrik geladen. Die Körperteile behalten ihre vorhandene Rig-Schnittstelle; statische Meshes pro Gelenk und Material werden zusammengefasst. Game-Core, Server, Kollisionsregeln, Preise und gespeicherte Profile werden nicht geändert.

## Tests

- `cd server && npm test`: lokale Engine-, Frontend- und Modelltests, einschliesslich aller Animationen, Geometrie-Cache, Klon-Paletten, Outfits und des unveränderten Kampfmassstabs.
- `node tests/browser-smoke.cjs`: zusätzlich zur bisherigen Browser-Suite werden alle 14 Charaktere im echten WebGL-Vorschaurenderer aus drei Perspektiven gezeichnet und auf sichtbare Modellpixel geprüft. Die Browser-Workflow-Artefakte enthalten die erzeugten 3D-Ansichten.
- Die Studio-Vergleiche oben sind keine Screenshots eines echten Mehrspieler-Matches. Eine Framerate-Messung auf physischer iPad-/iPhone-Hardware bleibt separat notwendig.
