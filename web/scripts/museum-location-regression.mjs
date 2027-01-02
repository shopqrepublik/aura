// Which museum does a position mean? Checked for every ELYIO museum guide on a
// grid of points inside the building and around it, next to the real directory
// of neighbouring museums (fixtures/museum-directory.json, a copy of the public
// API as it was on 2027-01-02, with its original coordinates).
//   --table prints the results as Markdown.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { distanceToMuseum, locateMuseum } from "../lib/museum-location.ts";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const { places } = read("../lib/data/museum-places.json");
const directory = read("./fixtures/museum-directory.json");
const GUIDES = Object.keys(places).slice(0, 26);
assert.equal(GUIDES.at(-1), "yale-new-haven");

// Museums abroad are not in the public directory; here they are added to it.
const museums = [...directory, ...GUIDES.filter((id) => !directory.some((m) => m.id === id)).map((id) => ({ id, name: places[id].name, lat: null, lng: null, geofence_radius_m: 150 }))];
const museum = (id) => museums.find((m) => m.id === id);
const M = 111_195;
const at = (point, accuracy) => locateMuseum({ ...point, accuracy }, museums, places);

/** The rule before this change: nearest directory point within its own radius. */
function before(point) {
  let nearest = null;
  for (const m of directory) {
    const distance = Math.hypot((m.lat - point.lat) * M, (m.lng - point.lng) * M * Math.cos((point.lat * Math.PI) / 180));
    if (distance <= m.geofence_radius_m && (!nearest || distance < nearest.distance)) nearest = { id: m.id, distance };
  }
  return nearest?.id ?? null;
}

const results = [];
for (const id of GUIDES) {
  const place = places[id];
  const points = { inside: [], outside: [] };
  const corners = place.outline.flat();
  const [south, north] = [Math.min(...corners.map((c) => c[0])), Math.max(...corners.map((c) => c[0]))];
  const [west, east] = [Math.min(...corners.map((c) => c[1])), Math.max(...corners.map((c) => c[1]))];
  const steps = 60;
  for (let i = 0; i <= steps; i++) for (let j = 0; j <= steps; j++) {
    const point = { lat: south - 0.0004 + ((north - south + 0.0008) * i) / steps, lng: west - 0.0006 + ((east - west + 0.0012) * j) / steps };
    const distance = distanceToMuseum({ ...point, accuracy: 0 }, museum(id), place);
    if (distance === 0) points.inside.push(point);
    else if (distance <= 30) points.outside.push(point);
  }
  assert.ok(points.inside.length > 20, `${id}: no points inside`);
  const row = { id };
  for (const [where, list] of Object.entries(points)) for (const accuracy of [10, 30, 65, 100]) {
    const found = list.map((point) => at(point, accuracy));
    const right = found.filter((f) => f.museum?.id === id).length;
    const wrong = found.filter((f) => f.museum && f.museum.id !== id);
    if (where === "inside") {
      assert.deepEqual([...new Set(wrong.map((f) => f.museum.id))], [], `${id}: wrong museum inside, accuracy ${accuracy} m`);
      assert.ok(found.every((f) => f.nearby.some((m) => m.id === id)), `${id}: the right museum is always offered`);
    }
    row[`${where}${accuracy}`] = Math.round((100 * right) / list.length);
    row[`${where}${accuracy}wrong`] = Math.round((100 * wrong.length) / list.length);
  }
  const old = points.inside.map(before);
  row.before = Math.round((100 * old.filter((x) => x === id).length) / old.length);
  row.beforeWrong = Math.round((100 * old.filter((x) => x && x !== id).length) / old.length);
  assert.ok(row.inside10 >= 50, `${id}: found at only ${row.inside10}% of points inside`);
  results.push(row);
}

// Too vague: never a museum by itself, always a choice.
for (const accuracy of [151, 500, 3000]) {
  const found = at(places.louvre, accuracy);
  assert.equal(found.museum, null, `accuracy ${accuracy} m must not name a museum`);
  assert.ok(found.nearby.some((m) => m.id === "louvre") && found.nearby.length <= 3);
}
// Rue de la Légion d'Honneur, between the two entrances.
const street = at({ lat: 48.86035, lng: 2.32515 }, 15);
assert.equal(street.museum, null);
assert.deepEqual(street.nearby.slice(0, 2).map((m) => m.id).sort(), ["museofile_m5059", "orsay"]);
// Each of the two when the visitor is clearly in it.
assert.equal(at(places.orsay, 20).museum?.id, "orsay");
assert.equal(at({ lat: 48.86045, lng: 2.3240 }, 10).museum?.id, "museofile_m5059");
// Places that are not museums.
for (const [name, point] of Object.entries({ concorde: { lat: 48.86563, lng: 2.32124 }, "Pont Neuf": { lat: 48.8571, lng: 2.3417 }, "Versailles town hall": { lat: 48.8014, lng: 2.1301 } })) {
  assert.equal(GUIDES.includes(at(point, 15).museum?.id), false, `${name} is not a museum guide`);
}
// Trianon belongs to the Versailles estate.
assert.equal(at({ lat: 48.81555, lng: 2.1096 }, 20).museum?.id, "versailles");
// Directory museums without checked geography work as before when they stand alone,
assert.equal(locateMuseum({ lat: 45, lng: 3, accuracy: 20 }, [{ id: "a", lat: 45.001, lng: 3, geofence_radius_m: 220 }], {}).museum?.id, "a");
// and are asked about when two could be meant.
const pair = [{ id: "a", lat: 45, lng: 3, geofence_radius_m: 220 }, { id: "b", lat: 45.0005, lng: 3, geofence_radius_m: 220 }];
assert.deepEqual([locateMuseum({ lat: 45, lng: 3, accuracy: 20 }, pair, {}).museum, locateMuseum({ lat: 45, lng: 3, accuracy: 20 }, pair, {}).nearby.length], [null, 2]);
assert.deepEqual(locateMuseum({ lat: 45, lng: 3, accuracy: 20 }, [{ id: "x", lat: null, lng: null, geofence_radius_m: 150 }], {}), { museum: null, nearby: [] });

// Zones of the guides themselves.
const overlaps = [];
for (const id of GUIDES) for (const other of Object.keys(places)) {
  if (other === id || (GUIDES.includes(other) && other < id)) continue;
  const edges = [...(places[id].outline?.flat() ?? [])].map(([lat, lng]) => distanceToMuseum({ lat, lng, accuracy: 0 }, { ...places[other], id: other }, places[other]));
  const gap = Math.round(Math.min(...edges));
  if (gap < 100) overlaps.push(`${id} / ${other}: ${gap} m`);
}

if (process.argv.includes("--table")) {
  console.log("| id | before: right / wrong | inside ±10 m | ±30 m | ±65 m | ±100 m | within 30 m outside, ±10 m: right / wrong |\n|---|---|---|---|---|---|---|");
  for (const r of results) console.log(`| ${r.id} | ${directory.some((m) => m.id === r.id) ? `${r.before}% / ${r.beforeWrong}%` : "not in the directory"} | ${r.inside10}% | ${r.inside30}% | ${r.inside65}% | ${r.inside100}% | ${r.outside10}% / ${r.outside10wrong}% |`);
  console.log(`\nClosest neighbours: ${overlaps.join("; ")}`);
}
console.log("museum-location-regression: PASS");
