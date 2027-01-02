// Which museum a position means. Pure, so every case can be tested without a
// browser. The position never leaves the device.

export interface Position { lat: number; lng: number; accuracy: number }

/** Checked geography of a museum: its outline, or a point with its real size. */
export interface MuseumPlace {
  lat: number;
  lng: number;
  outline?: number[][][];
  radius?: number;
}

interface LocatedMuseum { id: string; lat: number | null; lng: number | null; geofence_radius_m: number }

/** Entrances, queues and courtyards outside the walls, and ordinary GPS drift. */
export const MUSEUM_MARGIN_M = 50;
/** A vaguer position never names a museum by itself. */
export const MAX_ACCURACY_M = 150;
/** Two places closer than this cannot be told apart by a phone. */
const MIN_DIFFERENCE_M = 30;
/** Directory points that were not checked are often this far off. */
const UNCHECKED_DIFFERENCE_M = 100;
const MAX_NEARBY_M = 1000;
const MAX_OPTIONS = 3;

const METERS_PER_DEGREE = 111_195;

/** Local metres around the visitor; exact enough within a few kilometres. */
function offset(from: Position, lat: number, lng: number): [number, number] {
  return [(lng - from.lng) * METERS_PER_DEGREE * Math.cos((from.lat * Math.PI) / 180), (lat - from.lat) * METERS_PER_DEGREE];
}

function distanceToRing(position: Position, ring: number[][]): number {
  const points = ring.map(([lat, lng]) => offset(position, lat, lng));
  let inside = false;
  let nearest = Infinity;
  points.forEach(([x1, y1], index) => {
    const [x2, y2] = points[(index + 1) % points.length];
    if (y1 > 0 !== y2 > 0 && 0 < x1 + ((x2 - x1) * -y1) / (y2 - y1)) inside = !inside;
    const length = (x2 - x1) ** 2 + (y2 - y1) ** 2;
    const along = length ? Math.max(0, Math.min(1, -(x1 * (x2 - x1) + y1 * (y2 - y1)) / length)) : 0;
    nearest = Math.min(nearest, Math.hypot(x1 + along * (x2 - x1), y1 + along * (y2 - y1)));
  });
  return inside ? 0 : nearest;
}

/** Metres to the museum itself: 0 inside its walls. */
export function distanceToMuseum(position: Position, museum: LocatedMuseum, place?: MuseumPlace): number {
  if (place?.outline) return Math.min(...place.outline.map((ring) => distanceToRing(position, ring)));
  const lat = place?.lat ?? museum.lat;
  const lng = place?.lng ?? museum.lng;
  if (lat == null || lng == null) return Infinity;
  return Math.max(0, Math.hypot(...offset(position, lat, lng)) - (place?.radius ?? 0));
}

/**
 * `museum` only when the position allows a single answer. Otherwise `nearby`
 * holds the possible ones, nearest first, for the visitor to choose from.
 */
export function locateMuseum<M extends LocatedMuseum>(position: Position, museums: M[], places: Record<string, MuseumPlace>): { museum: M | null; nearby: M[] } {
  const slack = Math.min(position.accuracy, MAX_NEARBY_M);
  const possible = museums
    .map((museum) => {
      const place = places[museum.id];
      return { museum, checked: !!place, distance: distanceToMuseum(position, museum, place), reach: place ? MUSEUM_MARGIN_M : museum.geofence_radius_m };
    })
    .filter(({ distance, reach }) => distance <= reach + slack)
    .sort((a, b) => a.distance - b.distance);
  const nearby = possible.slice(0, MAX_OPTIONS).map(({ museum }) => museum);
  const [best, ...others] = possible;
  if (!best || position.accuracy > MAX_ACCURACY_M || best.distance > best.reach) return { museum: null, nearby };
  const rival = others.some((other) => other.distance - best.distance < Math.max(position.accuracy, best.checked && other.checked ? MIN_DIFFERENCE_M : UNCHECKED_DIFFERENCE_M));
  return { museum: rival ? null : best.museum, nearby };
}
