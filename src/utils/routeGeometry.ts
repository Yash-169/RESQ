import type { LatLngPoint } from '../types/dispatch';
import { haversineMeters } from './mapsQuota';

export interface NormalizedRouteGeometry {
  path: LatLngPoint[];
  segmentDistancesMeters: number[];
  cumulativeDistancesMeters: number[];
  segmentBearingsDeg: number[];
  totalDistanceMeters: number;
}

export interface RouteSample {
  position: LatLngPoint;
  heading: number;
  t: number;
  segmentIndex: number;
  distanceTraveledMeters: number;
}

export interface RouteProjection {
  t: number;
  position: LatLngPoint;
  heading: number;
  segmentIndex: number;
  distanceToRouteMeters: number;
}

export function isValidLatLng(point: LatLngPoint | null | undefined): point is LatLngPoint {
  if (!point) return false;
  return (
    Number.isFinite(point.lat) &&
    Number.isFinite(point.lng) &&
    point.lat >= -90 &&
    point.lat <= 90 &&
    point.lng >= -180 &&
    point.lng <= 180
  );
}

/**
 * Forward geodesic bearing in degrees [0, 360), where 0 = North, 90 = East.
 */
export function computeBearingDeg(from: LatLngPoint, to: LatLngPoint): number {
  if (!isValidLatLng(from) || !isValidLatLng(to)) return 0;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);

  if (Math.abs(x) < 1e-12 && Math.abs(y) < 1e-12) return 0;
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/**
 * Shortest-path angular smoothing between two compass bearings [0, 360).
 * Prevents 359° -> 1° wraparound spins.
 */
export function smoothBearingDeg(
  prevDeg: number,
  targetDeg: number,
  alpha: number
): number {
  const safePrev = Number.isFinite(prevDeg) ? ((prevDeg % 360) + 360) % 360 : 0;
  const safeTarget = Number.isFinite(targetDeg)
    ? ((targetDeg % 360) + 360) % 360
    : safePrev;
  const clampedAlpha = Number.isFinite(alpha)
    ? Math.max(0, Math.min(1, alpha))
    : 1;

  const delta = ((safeTarget - safePrev + 540) % 360) - 180;
  return ((safePrev + delta * clampedAlpha) % 360 + 360) % 360;
}

/**
 * Normalizes and deduplicates consecutive duplicate or near-identical points.
 */
export function normalizeRoutePath(
  rawPoints: ReadonlyArray<LatLngPoint>,
  minSeparationMeters = 0.5
): LatLngPoint[] {
  const clean: LatLngPoint[] = [];

  for (const pt of rawPoints) {
    if (!isValidLatLng(pt)) continue;
    const candidate: LatLngPoint = { lat: Number(pt.lat), lng: Number(pt.lng) };
    const prev = clean[clean.length - 1];
    if (!prev) {
      clean.push(candidate);
      continue;
    }

    const latDiff = Math.abs(prev.lat - candidate.lat);
    const lngDiff = Math.abs(prev.lng - candidate.lng);
    if (latDiff <= 1e-7 && lngDiff <= 1e-7) {
      continue;
    }

    if (haversineMeters(prev, candidate) < minSeparationMeters) {
      continue;
    }

    clean.push(candidate);
  }

  // Always preserve exact final endpoint if rawPoints ended further than 1e-7 from prev
  // when deduplication dropped a short final stub on a multi-point path.
  if (rawPoints.length >= 2 && clean.length === 1) {
    const lastValid = [...rawPoints].reverse().find(isValidLatLng);
    if (
      lastValid &&
      (Math.abs(lastValid.lat - clean[0].lat) > 1e-7 ||
        Math.abs(lastValid.lng - clean[0].lng) > 1e-7)
    ) {
      clean.push({ lat: Number(lastValid.lat), lng: Number(lastValid.lng) });
    }
  }

  return clean;
}

/**
 * Precomputes cumulative distances and per-segment bearings once per route update.
 */
export function buildRouteGeometry(
  rawPoints: ReadonlyArray<LatLngPoint>,
  minSeparationMeters = 0.5
): NormalizedRouteGeometry | null {
  const path = normalizeRoutePath(rawPoints, minSeparationMeters);
  if (path.length === 0) return null;

  const segmentDistancesMeters: number[] = [];
  const cumulativeDistancesMeters: number[] = [0];
  const segmentBearingsDeg: number[] = [];

  let totalDistanceMeters = 0;

  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i];
    const b = path[i + 1];
    const dist = Math.max(0, haversineMeters(a, b));
    totalDistanceMeters += dist;
    segmentDistancesMeters.push(dist);
    cumulativeDistancesMeters.push(totalDistanceMeters);
    segmentBearingsDeg.push(computeBearingDeg(a, b));
  }

  return {
    path,
    segmentDistancesMeters,
    cumulativeDistancesMeters,
    segmentBearingsDeg,
    totalDistanceMeters,
  };
}

/**
 * Samples exact interpolated position and forward bearing at normalized progress t in [0, 1].
 */
export function sampleRouteAtProgress(
  geometry: NormalizedRouteGeometry | null,
  rawT: number,
  fallbackOrigin?: LatLngPoint,
  fallbackHeading = 0
): RouteSample {
  const t = Number.isFinite(rawT) ? Math.max(0, Math.min(1, rawT)) : 0;

  if (!geometry || geometry.path.length === 0) {
    return {
      position: fallbackOrigin ?? { lat: 0, lng: 0 },
      heading: fallbackHeading,
      t,
      segmentIndex: 0,
      distanceTraveledMeters: 0,
    };
  }

  const { path, segmentDistancesMeters, cumulativeDistancesMeters, segmentBearingsDeg, totalDistanceMeters } =
    geometry;

  if (path.length === 1 || totalDistanceMeters <= 0 || segmentDistancesMeters.length === 0) {
    return {
      position: { ...path[0] },
      heading: fallbackHeading,
      t,
      segmentIndex: 0,
      distanceTraveledMeters: 0,
    };
  }

  if (t <= 0) {
    return {
      position: { ...path[0] },
      heading: segmentBearingsDeg[0] ?? fallbackHeading,
      t: 0,
      segmentIndex: 0,
      distanceTraveledMeters: 0,
    };
  }

  if (t >= 1) {
    const lastSeg = segmentBearingsDeg.length - 1;
    return {
      position: { ...path[path.length - 1] },
      heading: segmentBearingsDeg[lastSeg] ?? fallbackHeading,
      t: 1,
      segmentIndex: lastSeg,
      distanceTraveledMeters: totalDistanceMeters,
    };
  }

  const targetDist = t * totalDistanceMeters;

  // Binary search segment index i such that cumulativeDistancesMeters[i] <= targetDist <= cumulativeDistancesMeters[i + 1]
  let lo = 0;
  let hi = segmentDistancesMeters.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cumulativeDistancesMeters[mid + 1] < targetDist) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }

  const segIdx = lo;
  const segStartDist = cumulativeDistancesMeters[segIdx];
  const segLen = segmentDistancesMeters[segIdx];
  const localT =
    segLen > 0 ? Math.max(0, Math.min(1, (targetDist - segStartDist) / segLen)) : 0;

  const a = path[segIdx];
  const b = path[segIdx + 1];

  return {
    position: {
      lat: a.lat + (b.lat - a.lat) * localT,
      lng: a.lng + (b.lng - a.lng) * localT,
    },
    heading: segmentBearingsDeg[segIdx] ?? fallbackHeading,
    t,
    segmentIndex: segIdx,
    distanceTraveledMeters: targetDist,
  };
}

/**
 * Projects an arbitrary point onto the nearest point on a normalized route polyline.
 * Used on route recalculation so the ambulance stays snapped on-route without jumping.
 */
export function projectPointOntoRoute(
  geometry: NormalizedRouteGeometry | null,
  point: LatLngPoint | null
): RouteProjection | null {
  if (!geometry || geometry.path.length === 0 || !isValidLatLng(point)) {
    return null;
  }

  const { path, segmentDistancesMeters, cumulativeDistancesMeters, segmentBearingsDeg, totalDistanceMeters } =
    geometry;

  if (path.length === 1 || totalDistanceMeters <= 0 || segmentDistancesMeters.length === 0) {
    return {
      t: 0,
      position: { ...path[0] },
      heading: 0,
      segmentIndex: 0,
      distanceToRouteMeters: haversineMeters(point, path[0]),
    };
  }

  const cosLat = Math.max(0.01, Math.cos((point.lat * Math.PI) / 180));
  let bestDistMeters = Infinity;
  let bestProjection: RouteProjection | null = null;

  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i];
    const b = path[i + 1];

    const ax = a.lng * cosLat;
    const ay = a.lat;
    const bx = b.lng * cosLat;
    const by = b.lat;
    const px = point.lng * cosLat;
    const py = point.lat;

    const abx = bx - ax;
    const aby = by - ay;
    const abLenSq = abx * abx + aby * aby;

    const segT =
      abLenSq > 1e-18
        ? Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / abLenSq))
        : 0;

    const proj: LatLngPoint = {
      lat: a.lat + (b.lat - a.lat) * segT,
      lng: a.lng + (b.lng - a.lng) * segT,
    };

    const distMeters = haversineMeters(point, proj);
    if (distMeters < bestDistMeters) {
      bestDistMeters = distMeters;
      const distAlong =
        cumulativeDistancesMeters[i] + segmentDistancesMeters[i] * segT;
      bestProjection = {
        t: Math.max(0, Math.min(1, distAlong / totalDistanceMeters)),
        position: proj,
        heading: segmentBearingsDeg[i] ?? 0,
        segmentIndex: i,
        distanceToRouteMeters: distMeters,
      };
    }
  }

  return bestProjection;
}
