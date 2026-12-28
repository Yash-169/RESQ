import { describe, expect, test } from 'bun:test';
import {
  buildRouteGeometry,
  computeBearingDeg,
  normalizeRoutePath,
  projectPointOntoRoute,
  sampleRouteAtProgress,
  smoothBearingDeg,
} from '../utils/routeGeometry';

const NORTH_EAST_CORRIDOR = [
  { lat: 19.076, lng: 72.8777 },
  { lat: 19.076, lng: 72.8777 }, // consecutive duplicate
  { lat: 19.0805, lng: 72.8777 }, // due North (~500m)
  { lat: 19.0805, lng: 72.8825 }, // due East (~505m)
];

describe('single-source-of-truth route geometry & ambulance tracking', () => {
  test('normalizeRoutePath removes consecutive duplicates and invalid coordinates', () => {
    const cleaned = normalizeRoutePath([
      { lat: Number.NaN, lng: 72.8 },
      { lat: 19.076, lng: 72.8777 },
      { lat: 19.076, lng: 72.8777 },
      { lat: 19.07600001, lng: 72.87770001 },
      { lat: 19.0805, lng: 72.8777 },
      { lat: 120, lng: 72.88 }, // out-of-range lat
    ]);

    expect(cleaned).toHaveLength(2);
    expect(cleaned[0]).toEqual({ lat: 19.076, lng: 72.8777 });
    expect(cleaned[1]).toEqual({ lat: 19.0805, lng: 72.8777 });
  });

  test('buildRouteGeometry computes cumulative distances and segment bearings accurately', () => {
    const geom = buildRouteGeometry(NORTH_EAST_CORRIDOR);
    expect(geom).not.toBeNull();
    if (!geom) return;

    expect(geom.path).toHaveLength(3);
    expect(geom.segmentDistancesMeters).toHaveLength(2);
    expect(geom.cumulativeDistancesMeters).toHaveLength(3);
    expect(geom.cumulativeDistancesMeters[0]).toBe(0);
    expect(geom.cumulativeDistancesMeters[2]).toBeCloseTo(geom.totalDistanceMeters, 6);

    // Segment 0 goes due North (~0 deg), Segment 1 goes due East (~90 deg)
    expect(geom.segmentBearingsDeg[0]).toBeLessThan(1);
    expect(geom.segmentBearingsDeg[1]).toBeGreaterThan(89);
    expect(geom.segmentBearingsDeg[1]).toBeLessThan(91);
  });

  test('sampleRouteAtProgress clamps t at 0, 0.5, and 1 and snaps arrived end strictly to route end', () => {
    const geom = buildRouteGeometry(NORTH_EAST_CORRIDOR);
    expect(geom).not.toBeNull();
    if (!geom) return;

    const atNeg = sampleRouteAtProgress(geom, -0.4);
    expect(atNeg.t).toBe(0);
    expect(atNeg.position).toEqual(geom.path[0]);
    expect(atNeg.heading).toBeCloseTo(geom.segmentBearingsDeg[0], 4);

    const atMid = sampleRouteAtProgress(geom, 0.5);
    expect(atMid.t).toBe(0.5);
    expect(atMid.distanceTraveledMeters).toBeCloseTo(geom.totalDistanceMeters * 0.5, 4);
    // Should sit strictly on the polyline (either North leg or East leg around corner)
    expect(atMid.position.lat).toBeGreaterThanOrEqual(19.076);
    expect(atMid.position.lat).toBeLessThanOrEqual(19.0805);

    const atEnd = sampleRouteAtProgress(geom, 1.8);
    expect(atEnd.t).toBe(1);
    expect(atEnd.position).toEqual(geom.path[geom.path.length - 1]);
    expect(atEnd.heading).toBeCloseTo(geom.segmentBearingsDeg[1], 4);

    const atNaN = sampleRouteAtProgress(geom, Number.NaN, { lat: 19.07, lng: 72.87 }, 42);
    expect(atNaN.t).toBe(0);
    expect(atNaN.position).toEqual(geom.path[0]);
  });

  test('handles 1-point and zero-length routes gracefully without NaN', () => {
    const single = buildRouteGeometry([{ lat: 19.076, lng: 72.8777 }]);
    expect(single).not.toBeNull();
    if (!single) return;

    expect(single.totalDistanceMeters).toBe(0);
    const sample = sampleRouteAtProgress(single, 0.6, undefined, 125);
    expect(sample.position).toEqual({ lat: 19.076, lng: 72.8777 });
    expect(sample.heading).toBe(125);

    const empty = sampleRouteAtProgress(null, 0.5, { lat: 19.05, lng: 72.85 }, 90);
    expect(empty.position).toEqual({ lat: 19.05, lng: 72.85 });
    expect(empty.heading).toBe(90);
  });

  test('smoothBearingDeg takes shortest angular path across 359° -> 1° wraparound', () => {
    const stepped = smoothBearingDeg(358, 2, 0.5);
    expect(stepped).toBeCloseTo(0, 6);

    const steppedReverse = smoothBearingDeg(2, 358, 0.5);
    expect(steppedReverse).toBeCloseTo(0, 6);

    const cardinal = computeBearingDeg(
      { lat: 19.076, lng: 72.8777 },
      { lat: 19.076, lng: 72.8877 }
    );
    expect(cardinal).toBeCloseTo(90, 0);
  });

  test('projectPointOntoRoute keeps ambulance snapped onto updated route polyline without teleporting', () => {
    const originalGeom = buildRouteGeometry(NORTH_EAST_CORRIDOR);
    expect(originalGeom).not.toBeNull();
    if (!originalGeom) return;

    const currentSample = sampleRouteAtProgress(originalGeom, 0.5);

    // Recalculated route shifts slightly east at the corner
    const recalculatedGeom = buildRouteGeometry([
      { lat: 19.076, lng: 72.8777 },
      { lat: 19.0805, lng: 72.8781 },
      { lat: 19.0805, lng: 72.884 },
    ]);

    const projected = projectPointOntoRoute(recalculatedGeom, currentSample.position);
    expect(projected).not.toBeNull();
    if (!projected || !recalculatedGeom) return;

    expect(projected.t).toBeGreaterThan(0);
    expect(projected.t).toBeLessThan(1);
    expect(projected.distanceToRouteMeters).toBeLessThan(80);

    // Resampling at projected.t returns the exact snapped point on the new polyline
    const resampled = sampleRouteAtProgress(recalculatedGeom, projected.t);
    expect(resampled.position.lat).toBeCloseTo(projected.position.lat, 4);
    expect(resampled.position.lng).toBeCloseTo(projected.position.lng, 4);
  });
});
