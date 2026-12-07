/**
 * Static geometry for the county map on the Members page: one SVG path and
 * bounding box per county, and a centre point per constituency. Built once at
 * module load from the kenya-regions outlines; no mapping library needed.
 */
import { constituencies } from "kenya-regions/constituencies";
import { type CountyOutline, countyOutlines } from "kenya-regions/outlines";

/** Normalise a county name for joining outline features to member rows:
 *  "Elgeyo-Marakwet" and "Elgeyo Marakwet" must land on the same key. */
export const countyKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");

/** mzalendo records a Diaspora senate seat as a county; it has no polygon, so
 *  the map shows it as a small button instead of a shape. */
export const DIASPORA_KEY = countyKey("Diaspora");

type Point = [number, number];

/** Rings in the coarse outlines can arrive as [lng, lat] pairs or as flat
 *  [lng, lat, lng, lat…] number runs, depending on how the module was
 *  bundled. Normalise to pairs once so the rest only ever sees one shape. */
function ringPoints(ring: unknown): Point[] {
  if (!Array.isArray(ring) || ring.length === 0) return [];
  if (typeof ring[0] === "number") {
    const numbers = ring as number[];
    const pairs: Point[] = [];
    for (let i = 0; i + 1 < numbers.length; i += 2) {
      pairs.push([numbers[i], numbers[i + 1]]);
    }
    return pairs;
  }
  return ring as Point[];
}

function polygonsOf(geometry: CountyOutline["geometry"]): Point[][][] {
  // Polygon coordinates are the rings; MultiPolygon coordinates are
  // polygons of rings.
  const raw = (
    geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates
  ) as unknown[][];
  return raw
    .map((polygon) => (Array.isArray(polygon) ? polygon.map(ringPoints) : []))
    .filter((polygon) => polygon.length > 0);
}

let minLng = Infinity;
let maxLng = -Infinity;
let minLat = Infinity;
let maxLat = -Infinity;
for (const feature of countyOutlines.features) {
  for (const polygon of polygonsOf(feature.geometry)) {
    for (const ring of polygon) {
      for (const [lng, lat] of ring) {
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      }
    }
  }
}

// Kenya sits on the equator, so a linear projection to SVG coordinates
// keeps the counties recognisable without a mapping library.
export const MAP_WIDTH = 760;
const MAP_SCALE = MAP_WIDTH / (maxLng - minLng);
export const MAP_HEIGHT = Math.round((maxLat - minLat) * MAP_SCALE);

const project = ([lng, lat]: Point): Point => [
  (lng - minLng) * MAP_SCALE,
  (maxLat - lat) * MAP_SCALE,
];

function ringPath(ring: Point[]): string {
  let d = "";
  ring.forEach((point, i) => {
    const [x, y] = project(point);
    d += `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
  });
  return `${d} Z`;
}

export interface CountyShape {
  key: string;
  name: string;
  /** IEBC county number, 1 (Mombasa) to 47 (Nairobi). */
  code: number;
  path: string;
  /** [minX, minY, maxX, maxY] in map coordinates, for zooming in. */
  box: [number, number, number, number];
}

export const COUNTIES: CountyShape[] = countyOutlines.features.map((feature) => {
  const polygons = polygonsOf(feature.geometry);
  const points = polygons.flat(2).map(project);
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  return {
    key: countyKey(feature.properties.name),
    name: feature.properties.name,
    code: Number(feature.properties.code),
    path: polygons.map((polygon) => polygon.map(ringPath).join(" ")).join(" "),
    box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
  };
});

export const COUNTY_BY_KEY = new Map(COUNTIES.map((c) => [c.key, c]));

const keyByCode = new Map(COUNTIES.map((c) => [c.code, c.key]));

export interface ConstituencyPoint {
  name: string;
  x: number;
  y: number;
}

/** County key → its constituencies' centre points. The outlines package has
 *  no constituency borders, only these centres. */
export const CONSTITUENCIES_BY_COUNTY = new Map<string, ConstituencyPoint[]>();
for (const c of constituencies) {
  const key = keyByCode.get(Number(c.countyCode));
  if (!key || !c.centroid) continue;
  const [x, y] = project([c.centroid.lng, c.centroid.lat]);
  const list = CONSTITUENCIES_BY_COUNTY.get(key) ?? [];
  list.push({ name: c.name, x, y });
  CONSTITUENCIES_BY_COUNTY.set(key, list);
}

/** A viewBox that frames one county with some room around it. `ratio` is the
 *  shape of the box the map is drawn in (width / height), so the county fills
 *  it; it defaults to the map's own shape. */
export function zoomViewBox(box: CountyShape["box"], ratio = MAP_WIDTH / MAP_HEIGHT): string {
  const [x0, y0, x1, y1] = box;
  // Room around the county grows with its size, so tiny Nairobi still
  // fills most of the box and big Marsabit keeps its neighbours in view.
  let w = (x1 - x0) * 1.3 + 4;
  let h = (y1 - y0) * 1.3 + 4;
  if (w / h > ratio) h = w / ratio;
  else w = h * ratio;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  return `${(cx - w / 2).toFixed(1)} ${(cy - h / 2).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`;
}
