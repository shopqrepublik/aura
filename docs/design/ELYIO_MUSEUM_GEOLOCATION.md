# Museum geolocation accuracy

Checked on 2027-01-02. The 26 museums are the published ELYIO guides: 12 French museums that the scanner can detect, and 14 abroad that it cannot yet, because the public museum directory holds French museums only.

| Museum | Old coordinates | Checked coordinates (building centre) | Offset | Old radius | New zone: building outline + 50 m, as a radius | Sources | Before, inside: right / wrong | Now, inside, GPS ±10 m | Now, ±65 m |
|---|---|---|---|---|---|---|---|---|---|
| Musée du Louvre | 48.86079, 2.33782 | 48.86074, 2.33680 | 75 m | 180 m | 422 m | r7515426; Q19675 (82 m apart) | 75% / 3% | 99% | 98% |
| Musée d'Orsay | 48.85916, 2.32367 | 48.85993, 2.32654 | 226 m | 180 m | 151 m | w63178753; Q23402 (5 m apart) | 0% / 74% | 100% | 89% |
| Musée de l'Orangerie | 48.86805, 2.32662 | 48.86377, 2.32266 | 558 m | 180 m | 102 m | w54188996; Q726781 (12 m apart) | 0% / 0% | 100% | 100% |
| Château de Versailles | 48.80454, 2.13405 | 48.80447, 2.12138 | 928 m | 220 m | 271 m | r1149002, r12426409, r11724480; Q2946 (85 m apart) | 0% / 0% | 100% | 100% |
| Musée Carnavalet | 48.85699, 2.36286 | 48.85733, 2.36248 | 47 m | 180 m | 98 m | r2405955; Q640447 (20 m apart) | 90% / 10% | 100% | 88% |
| Musée de Cluny | 48.85044, 2.34455 | 48.85061, 2.34366 | 68 m | 180 m | 113 m | w56640163; Q1124095 (24 m apart) | 100% / 0% | 100% | 100% |
| Musée de l'Armée | 48.85822, 2.31289 | 48.85595, 2.31263 | 253 m | 180 m | 236 m | r1463538; Q1996069 (111 m apart) | 17% / 18% | 71% | 51% |
| Musée du quai Branly | 48.86151, 2.29771 | 48.86095, 2.29789 | 63 m | 180 m | 185 m | w17954721; Q167863 (31 m apart) | 100% / 0% | 100% | 100% |
| Musée Guimet | 48.86425, 2.29375 | 48.86542, 2.29358 | 131 m | 180 m | 92 m | w79641993; Q860994 (28 m apart) | 100% / 0% | 100% | 100% |
| Musée Picasso Paris | 48.85970, 2.36264 | 48.85986, 2.36212 | 43 m | 180 m | 103 m | w57745741; Q743206 (28 m apart) | 100% / 0% | 100% | 100% |
| Musée Rodin | 48.85587, 2.31598 | 48.85469, 2.31586 | 131 m | 180 m | 191 m | w472159547; Q650519 (74 m apart) | 69% / 0% | 100% | 95% |
| Petit Palais | 48.86609, 2.31376 | 48.86603, 2.31492 | 85 m | 180 m | 122 m | r2778854; Q820892 (27 m apart) | 100% / 0% | 100% | 100% |
| The National Gallery | none | 51.50893, -0.12883 | — | none | 154 m | w4372002; Q180788 (35 m apart) | — | 100% | 100% |
| Victoria and Albert Museum | none | 51.49692, -0.17221 | — | none | 190 m | r29795; Q213322 (42 m apart) | — | 100% | 100% |
| The Metropolitan Museum of Art | none | 40.77944, -73.96343 | — | none | 224 m | r3698894; Q160236 (9 m apart) | — | 100% | 100% |
| Rijksmuseum | none | 52.35986, 4.88513 | — | none | 176 m | w29989787; Q190804 (18 m apart) | — | 100% | 100% |
| Kunsthistorisches Museum Vienna | none | 48.20374, 16.36178 | — | none | 142 m | r20165; Q95569 (21 m apart) | — | 100% | 100% |
| Statens Museum for Kunst | none | 55.68879, 12.57835 | — | none | 144 m | w25451395; Q671384 (19 m apart) | — | 100% | 100% |
| Nordiska museet | none | 59.32915, 18.09387 | — | none | 127 m | w348345482; Q1142142 (30 m apart) | — | 100% | 100% |
| Princeton University Art Museum | none | 40.34719, -74.65793 | — | none | 123 m | r19423335; Q2603905 (11 m apart) | — | 100% | 100% |
| Cleveland Museum of Art | none | 41.50903, -81.61180 | — | none | 178 m | w109114109; Q657415 (18 m apart) | — | 100% | 100% |
| National Gallery of Art | none | 38.89132, -77.01991 | — | none | 172 m | w66418944, w66418590; Q214867 (11 m apart) | — | 100% | 100% |
| J. Paul Getty Museum | none | 34.07711, -118.47403 | — | none | 160 m | w1595697239; Q731126 (99 m apart) | — | 100% | 100% |
| Gemäldegalerie | none | 52.50851, 13.36491 | — | none | 131 m | r3626233; Q165631 (17 m apart) | — | 100% | 100% |
| Alte Pinakothek | none | 48.14829, 11.56996 | — | none | 130 m | w4647135; Q154568 (2 m apart) | — | 100% | 100% |
| Yale University Art Gallery | none | 41.30840, -72.93076 | — | none | 118 m | r6686912; Q1568434 (17 m apart) | — | 100% | 100% |

Percentages are shares of a grid of points inside the building. Where the new rule does not name the museum, it asks the visitor; inside all 26 buildings it never names a wrong one. Apart means the distance between the OpenStreetMap building centre and the Wikidata point.

## What was wrong

- Directory points come from the Museofile open data. Orsay, Orangerie and Versailles were 226 m, 558 m and 928 m away from their buildings.
- One radius of 180 m (220 m outside Paris) for every museum, whatever its size. Half of the Louvre's length is about 370 m.
- The nearest point always won, even when two museums were equally likely, and GPS accuracy was ignored.
- The Home screen used the first museum of the list (the Louvre) when none was known.

## How it works now

- `web/lib/data/museum-places.json`: outlines of the 26 museums and checked places of 10 neighbours. It takes precedence over directory coordinates; the database is not changed.
- `web/lib/museum-location.ts`: distance to the building, not to a point. A museum is named only if the accuracy is 150 m or better, the visitor is within 50 m of the building, and no other museum is nearly as close (30 m, or the GPS accuracy if larger; 100 m when a directory point is unchecked).
- Otherwise the scanner asks "Which museum are you in?" with up to three nearby museums. Scanning works without an answer. Such a choice stays marked as the visitor's own.
- After a rough first position a second, better one is requested once.
- A visitor's own choice is kept while the position allows it.
- Reloading the page no longer empties the stored visit until the next action.

## Neighbours

| Pair | Gap between buildings | Result |
|---|---|---|
| Louvre / Arts décoratifs | same palace | asks in the Rivoli wing border |
| Musée de l'Armée / Plans-reliefs | same building | asks near the Plans-reliefs rooms |
| Orsay / Légion d'honneur | 36 m | named inside, asks in the street |
| Carnavalet / Cognacq-Jay | 40 m | named inside, asks between them |
| Musée de l'Armée / Rodin | 56 m | named inside, asks with poor GPS |
| Guimet / Marine | 590 m, directory said 115 m | no longer confused |

## Not solved here

- The other French directory museums keep their Museofile points. Of 1,203 that could be compared with Wikidata, 185 are off by more than their own radius, 76 by more than 1 km.
- The 14 museums abroad: geography is ready, but detecting them means opening them in the public directory.
- Real GPS inside the buildings was not measured; positions were simulated.

## Checks

`npm run test:museum-location`. `/design` has a detection checker for any position and accuracy. Live run against the production API from a local build, with QA-marked scans: all 12 French museums detected; a Renoir at Orsay and a Modigliani at Orangerie were found in the right catalogue, with the catalogue value on the recap and in the journey.

Outlines © OpenStreetMap contributors (ODbL). Reference points: Wikidata (CC0). French addresses were also compared with the national address service (IGN Géoplateforme).
