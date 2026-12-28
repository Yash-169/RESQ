import { useCallback, useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import type { HospitalResult, LatLngPoint } from '../types/dispatch';
import { haversineMeters, notifyQuotaIfNeeded } from '../utils/mapsQuota';

type SearchNearbyPromise = ReturnType<
  typeof google.maps.places.Place.searchNearby
>;

export function useNearbyHospitals(center: LatLngPoint) {
  const placesLib = useMapsLibrary('places');
  const [hospitals, setHospitals] = useState<HospitalResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: SearchNearbyPromise;
  } | null>(null);

  // Round to ~110m precision so minor floating-point jitter does not refetch
  const centerLat = Number(center.lat.toFixed(3));
  const centerLng = Number(center.lng.toFixed(3));

  useEffect(() => {
    if (!placesLib) return;

    const requestKey = `${centerLat},${centerLng}::${retryCount}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: SearchNearbyPromise;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      lastFetchedKeyRef.current = null;
      const request: google.maps.places.SearchNearbyRequest = {
        fields: ['id', 'displayName', 'location', 'formattedAddress'],
        locationRestriction: {
          center: { lat: centerLat, lng: centerLng },
          radius: 7500,
        },
        includedPrimaryTypes: ['hospital'],
        maxResultCount: 5,
        rankPreference: placesLib.SearchNearbyRankPreference.DISTANCE,
      };
      activePromise = placesLib.Place.searchNearby(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    setIsLoading(true);
    setError(null);

    activePromise
      .then(({ places }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        setIsLoading(false);

        const mapped: HospitalResult[] = [];
        for (const place of places) {
          if (!place.location) continue;
          const loc: LatLngPoint = {
            lat: place.location.lat(),
            lng: place.location.lng(),
          };
          mapped.push({
            id: place.id,
            name: place.displayName || 'Hospital Facility',
            address: place.formattedAddress || 'Emergency Medical Center',
            location: loc,
            straightLineMeters: haversineMeters(
              { lat: centerLat, lng: centerLng },
              loc
            ),
          });
        }
        mapped.sort((a, b) => a.straightLineMeters - b.straightLineMeters);
        setHospitals(mapped);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        setIsLoading(false);
        notifyQuotaIfNeeded(err);
        console.error('Nearby hospitals search failed:', err);
        setError('Unable to load nearby hospitals right now.');
      });

    return () => {
      cancelled = true;
    };
  }, [placesLib, centerLat, centerLng, retryCount]);

  const retry = useCallback(() => {
    lastFetchedKeyRef.current = null;
    inFlightRef.current = null;
    setError(null);
    setRetryCount((c) => c + 1);
  }, []);

  return { hospitals, isLoading, error, retry };
}
