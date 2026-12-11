// GeoCheck – geometrija u metrima (HTRS96/TM, EPSG:3765, E,N). Port tools/geocheck/engine.js (V0.3)
// proširen rupama i multipoligonima. Rezultat NIJE geodetska izmjera ni pravni odmak.

export type XY = [number, number];
export type Ring = XY[];                                  // bez ponovljene zadnje točke
export interface PolygonGeom { outer: Ring; holes: Ring[] }
export type ParcelGeom = PolygonGeom[];                   // jedan ili više dijelova (MultiPolygon)

const EPS = 1e-8;
const cross = (a: XY, b: XY, c: XY) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
export function segDist(p: XY, a: XY, b: XY) {
  const x = b[0] - a[0], y = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1)));
  return Math.hypot(p[0] - a[0] - t * x, p[1] - a[1] - t * y);
}
function segmentsTouch(a: XY, b: XY, c: XY, d: XY) {
  const v = [cross(a, b, c), cross(a, b, d), cross(c, d, a), cross(c, d, b)];
  if (v[0] * v[1] < 0 && v[2] * v[3] < 0) return true;
  return ([[c, a, b], [d, a, b], [a, c, d], [b, c, d]] as [XY, XY, XY][]).some(([p, q, r]) => segDist(p, q, r) < EPS);
}
export const edges = (p: Ring): [XY, XY][] => p.map((a, i) => [a, p[(i + 1) % p.length]]);
export function ringArea(p: Ring) {
  const [x, y] = p[0];
  return Math.abs(edges(p).reduce((s, [a, b]) => s + (a[0] - x) * (b[1] - y) - (b[0] - x) * (a[1] - y), 0)) / 2;
}
export const polygonArea = (g: PolygonGeom) => ringArea(g.outer) - g.holes.reduce((s, h) => s + ringArea(h), 0);
export const parcelArea = (g: ParcelGeom) => g.reduce((s, p) => s + polygonArea(p), 0);

export function validRing(p: Ring): Ring {
  if (!Array.isArray(p) || p.length < 3 || p.length > 5000 || p.some((q) => !Array.isArray(q) || q.length !== 2 || q.some((x) => !Number.isFinite(x)))) throw Error('Neispravne koordinate poligona.');
  if (ringArea(p) < EPS) throw Error('Poligon nema površinu.');
  const e = edges(p);
  for (let i = 0; i < e.length; i++) {
    if (Math.hypot(e[i][0][0] - e[i][1][0], e[i][0][1] - e[i][1][1]) < EPS) throw Error('Duplikat točke.');
    for (let j = i + 1; j < e.length; j++)
      if (j !== i + 1 && !(i === 0 && j === e.length - 1) && segmentsTouch(...e[i], ...e[j])) throw Error('Samopresijecajući poligon.');
  }
  return p;
}

/** Strogo unutar prstena (rub se ne računa kao unutra). */
export function insideRing(p: XY, ring: Ring) {
  let v = false;
  for (const [a, b] of edges(ring)) {
    if (segDist(p, a, b) < EPS) return false;
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) v = !v;
  }
  return v;
}

export function validParcel(g: ParcelGeom): ParcelGeom {
  if (!g.length) throw Error('Nema geometrije čestice.');
  for (const part of g) {
    validRing(part.outer);
    for (const h of part.holes) {
      validRing(h);
      if (!h.every((pt) => insideRing(pt, part.outer))) throw Error('Rupa nije unutar vanjskog prstena.');
    }
  }
  return g;
}

export function rectangle(x: number, y: number, l: number, w: number, deg = 0): Ring {
  if (![x, y, l, w, deg].every(Number.isFinite) || l <= 0 || w <= 0) throw Error('Dimenzije moraju biti pozitivne.');
  const a = (deg * Math.PI) / 180;
  return ([[-l / 2, -w / 2], [l / 2, -w / 2], [l / 2, w / 2], [-l / 2, w / 2]] as XY[]).map(([u, v]) => [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a)]);
}

const minRingDist = (r: Ring, s: Ring) => {
  let d = Infinity;
  for (const a of edges(r)) for (const b of edges(s))
    d = Math.min(d, segDist(a[0], ...b), segDist(a[1], ...b), segDist(b[0], ...a), segDist(b[1], ...a));
  return d;
};

export interface GeoAssessment { contained: boolean; partIndex: number | null; clearanceM: number | null; parcelAreaM2: number; poolAreaM2: number }

/** Bazen mora biti cijeli unutar JEDNOG dijela čestice, izvan svih rupa, bez dodira granica. */
export function assess(parcel: ParcelGeom, pool: Ring): GeoAssessment {
  validParcel(parcel); validRing(pool);
  const poolE = edges(pool);
  for (let i = 0; i < parcel.length; i++) {
    const part = parcel[i];
    const rings = [part.outer, ...part.holes];
    const crossing = rings.some((r) => edges(r).some((a) => poolE.some((b) => segmentsTouch(...a, ...b))));
    if (crossing) continue;
    if (!pool.every((pt) => insideRing(pt, part.outer))) continue;
    if (part.holes.some((h) => pool.some((pt) => insideRing(pt, h)) || h.some((pt) => insideRing(pt, pool)))) continue;
    const clearance = Math.min(...rings.map((r) => minRingDist(r, pool)));
    return { contained: true, partIndex: i, clearanceM: clearance, parcelAreaM2: parcelArea(parcel), poolAreaM2: ringArea(pool) };
  }
  return { contained: false, partIndex: null, clearanceM: null, parcelAreaM2: parcelArea(parcel), poolAreaM2: ringArea(pool) };
}

/** HTRS96/TM okvir RH (provjera da nisu stupnjevi WGS84). */
export const inHtrsBounds = ([x, y]: XY) => x >= 100000 && x <= 900000 && y >= 4500000 && y <= 5300000;
