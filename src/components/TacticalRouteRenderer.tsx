import { useEffect, useRef } from 'react';
import { useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import type { LatLngPoint, RouteTelemetry } from '../types/dispatch';
import { notifyQuotaIfNeeded } from '../utils/mapsQuota';
import {
  buildRouteGeometry,
  type NormalizedRouteGeometry,
} from '../utils/routeGeometry';

interface TacticalRouteRendererProps {
  origin: LatLngPoint;
  destination: LatLngPoint | null;
  onTelemetryChange: (telemetry: RouteTelemetry | null) => void;
  onRouteError?: (message: string | null) => void;
}

function toLatLngPoint(
  pt:
    | google.maps.LatLng
    | google.maps.LatLngLiteral
    | google.maps.LatLngAltitudeLiteral
): LatLngPoint {
  return {
    lat: typeof pt.lat === 'function' ? pt.lat() : pt.lat,
    lng: typeof pt.lng === 'function' ? pt.lng() : pt.lng,
  };
}

function extractDirectionsPath(route: google.maps.DirectionsRoute): LatLngPoint[] {
  const stepPoints: LatLngPoint[] = [];
  for (const leg of route.legs ?? []) {
    for (const step of leg.steps ?? []) {
      for (const pt of step.path ?? []) {
        stepPoints.push(toLatLngPoint(pt));
      }
    }
  }
  if (stepPoints.length >= 2) {
    return stepPoints;
  }
  return (route.overview_path ?? []).map(toLatLngPoint);
}

const ROUTE_POLYLINE_OPTIONS: google.maps.PolylineOptions = {
  strokeColor: '#FF2D78',
  strokeOpacity: 0.94,
  strokeWeight: 4,
  geodesic: false,
  clickable: false,
  zIndex: 20,
};

export const TacticalRouteRenderer: React.FC<TacticalRouteRendererProps> = ({
  origin,
  destination,
  onTelemetryChange,
  onRouteError,
}) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');

  const routePolylineRef = useRef<google.maps.Polyline | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);

  const onTelemetryRef = useRef(onTelemetryChange);
  const onErrorRef = useRef(onRouteError);

  useEffect(() => {
    onTelemetryRef.current = onTelemetryChange;
    onErrorRef.current = onRouteError;
  });

  const clearRouteOverlays = () => {
    if (routePolylineRef.current) {
      routePolylineRef.current.setMap(null);
      routePolylineRef.current = null;
    }
  };

  const originLat = Number(origin.lat.toFixed(5));
  const originLng = Number(origin.lng.toFixed(5));
  const destLat = destination ? Number(destination.lat.toFixed(5)) : null;
  const destLng = destination ? Number(destination.lng.toFixed(5)) : null;

  useEffect(() => {
    if (destLat === null || destLng === null) {
      clearRouteOverlays();
      lastFetchedKeyRef.current = null;
      onTelemetryRef.current(null);
      onErrorRef.current?.(null);
      return;
    }

    if (!routesLib || !map) {
      clearRouteOverlays();
      return;
    }

    const requestKey = `${originLat},${originLng}->${destLat},${destLng}`;
    if (lastFetchedKeyRef.current === requestKey && routePolylineRef.current) {
      routePolylineRef.current.setMap(map);
      return;
    }

    let cancelled = false;
    onErrorRef.current?.(null);

    const fitGeometryBounds = (
      preferredBounds?: google.maps.LatLngBounds | null,
      geometry?: NormalizedRouteGeometry | null
    ) => {
      let bounds = preferredBounds ?? null;
      if (!bounds && geometry && geometry.path.length >= 1) {
        const computed = new google.maps.LatLngBounds();
        for (const pt of geometry.path) {
          computed.extend(pt);
        }
        bounds = computed;
      }
      if (!bounds) return;

      const isDesktop = window.innerWidth >= 1024;
      map.fitBounds(
        bounds,
        isDesktop
          ? { top: 88, right: 64, bottom: 64, left: 432 }
          : { top: 80, right: 44, bottom: 350, left: 44 }
      );
    };

    const commitSingleSourceRoute = (params: {
      rawPath: LatLngPoint[];
      distanceMeters?: number;
      durationMillis?: number;
      preferredBounds?: google.maps.LatLngBounds | null;
      isFallback?: boolean;
      errorMessage?: string | null;
    }) => {
      clearRouteOverlays();
      lastFetchedKeyRef.current = requestKey;

      const geometry = buildRouteGeometry(params.rawPath);
      if (!geometry || geometry.path.length === 0) {
        onTelemetryRef.current(null);
        onErrorRef.current?.(params.errorMessage ?? 'No drivable route found.');
        return;
      }

      // Render the pink Polyline strictly from the exact normalized geometry.path
      // used for ambulance position & bearing interpolation.
      if (geometry.path.length >= 2) {
        routePolylineRef.current = new google.maps.Polyline({
          map,
          path: geometry.path,
          ...ROUTE_POLYLINE_OPTIONS,
        });
      }

      fitGeometryBounds(params.preferredBounds, geometry);

      const resolvedDistance =
        params.distanceMeters && params.distanceMeters > 0
          ? params.distanceMeters
          : Math.round(geometry.totalDistanceMeters);
      const resolvedDuration =
        params.durationMillis && params.durationMillis > 0
          ? params.durationMillis
          : Math.max(60000, Math.round((resolvedDistance / 400) * 60000));

      onErrorRef.current?.(params.errorMessage ?? null);
      onTelemetryRef.current({
        distanceMeters: resolvedDistance,
        durationMillis: resolvedDuration,
        alternateDurationMillis: null,
        alternateMidpoint: null,
        primaryPath: geometry.path,
        geometry,
        isFallback: params.isFallback,
      });
    };

    const runLegacyDirectionsFallback = async () => {
      try {
        const directionsService = new routesLib.DirectionsService();
        const result = await directionsService.route({
          origin: { lat: originLat, lng: originLng },
          destination: { lat: destLat, lng: destLng },
          travelMode: google.maps.TravelMode.DRIVING,
          provideRouteAlternatives: false,
        });

        if (cancelled) return;

        const primaryRoute = result.routes?.[0];
        const rawPath = primaryRoute ? extractDirectionsPath(primaryRoute) : [];
        if (!primaryRoute || rawPath.length < 2) {
          commitSingleSourceRoute({
            rawPath: [
              { lat: originLat, lng: originLng },
              { lat: destLat, lng: destLng },
            ],
            isFallback: true,
            errorMessage: 'Road route unavailable; showing direct corridor.',
          });
          return;
        }

        const primaryLeg = primaryRoute.legs?.[0];
        commitSingleSourceRoute({
          rawPath,
          distanceMeters: primaryLeg?.distance?.value,
          durationMillis: primaryLeg?.duration?.value
            ? primaryLeg.duration.value * 1000
            : undefined,
          preferredBounds: primaryRoute.bounds ?? null,
          isFallback: false,
        });
      } catch (err: unknown) {
        if (cancelled) return;
        notifyQuotaIfNeeded(err);
        commitSingleSourceRoute({
          rawPath: [
            { lat: originLat, lng: originLng },
            { lat: destLat, lng: destLng },
          ],
          isFallback: true,
          errorMessage: 'Live road routing unavailable; showing direct corridor.',
        });
      }
    };

    const runPrimaryRoutesApi = async () => {
      try {
        const { routes } = await routesLib.Route.computeRoutes({
          origin: { lat: originLat, lng: originLng },
          destination: { lat: destLat, lng: destLng },
          travelMode: 'DRIVING',
          computeAlternativeRoutes: false,
          fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
        });
        if (cancelled) return;

        if (!routes || routes.length === 0) {
          await runLegacyDirectionsFallback();
          return;
        }

        const primaryRoute = routes[0];
        const rawPath = (primaryRoute.path ?? []).map(toLatLngPoint);
        if (rawPath.length < 2) {
          await runLegacyDirectionsFallback();
          return;
        }

        commitSingleSourceRoute({
          rawPath,
          distanceMeters: primaryRoute.distanceMeters ?? undefined,
          durationMillis: primaryRoute.durationMillis ?? undefined,
          preferredBounds: primaryRoute.viewport ?? null,
          isFallback: false,
        });
      } catch (err: unknown) {
        if (cancelled) return;
        notifyQuotaIfNeeded(err);
        await runLegacyDirectionsFallback();
      }
    };

    void runPrimaryRoutesApi();

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originLat, originLng, destLat, destLng]);

  useEffect(() => {
    return () => {
      clearRouteOverlays();
    };
  }, []);

  return null;
};
