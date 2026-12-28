import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { ArrowLeft, Crosshair, MapPin, Search, X } from 'lucide-react';
import { useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';
import type { LatLngPoint } from '../types/dispatch';
import { notifyQuotaIfNeeded } from '../utils/mapsQuota';
import { ResqPinLoaderMark } from './PostLoginLoader';

interface PickupSearchOverlayProps {
  open: boolean;
  currentCenter: LatLngPoint;
  onClose: () => void;
  onSelectLocation: (coords: LatLngPoint, label: string) => void;
  onUseCurrentGps: () => void;
  locatingGps: boolean;
  gpsError: string | null;
}

export const PickupSearchOverlay: React.FC<PickupSearchOverlayProps> = ({
  open,
  currentCenter,
  onClose,
  onSelectLocation,
  onUseCurrentGps,
  locatingGps,
  gpsError,
}) => {
  const placesLib = useMapsLibrary('places');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [selectingId, setSelectingId] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);

  const { suggestions, isLoading, error, retry, resetSession } =
    useAutocompleteSuggestions(query, {
      locationBias: {
        center: currentCenter,
        radius: 25000,
      },
    });

  useEffect(() => {
    if (open) {
      setDetailError(null);
      const id = window.setTimeout(() => inputRef.current?.focus(), 60);
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          onClose();
        }
      };
      window.addEventListener('keydown', onKeyDown);
      return () => {
        window.clearTimeout(id);
        window.removeEventListener('keydown', onKeyDown);
      };
    } else {
      setQuery('');
      resetSession();
    }
  }, [open, resetSession, onClose]);

  const handlePickSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      const pred = suggestion.placePrediction;
      setSelectingId(pred.placeId || pred.text.text);
      setDetailError(null);

      try {
        const place = pred.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location'],
        });

        if (place.location) {
          const coords: LatLngPoint = {
            lat: place.location.lat(),
            lng: place.location.lng(),
          };
          const shortName =
            place.displayName ||
            pred.mainText?.text ||
            place.formattedAddress ||
            pred.text.text;
          onSelectLocation(coords, shortName);
          resetSession();
          onClose();
        } else {
          setDetailError('Selected address has no coordinates.');
        }
      } catch (err: unknown) {
        notifyQuotaIfNeeded(err);
        console.error('Place detail fetch halted:', err);
        setDetailError('Unable to fetch location details.');
      } finally {
        setSelectingId(null);
      }
    },
    [placesLib, onSelectLocation, resetSession, onClose]
  );

  if (!open) return null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="resq-fade-in fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex flex-col sm:items-center sm:pt-14 sm:px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Set pickup location"
    >
      <div className="resq-sheet-up uber-sheet flex h-full w-full flex-col px-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:h-auto sm:max-h-[80vh] sm:max-w-md sm:rounded-2xl sm:border sm:p-5">
        <div className="flex items-center gap-3 pb-4">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to map"
            className="uber-surface flex h-11 w-11 items-center justify-center rounded-full text-white transition-colors hover:bg-white/10 active:scale-[0.98] cursor-pointer shrink-0"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <h2 className="text-[17px] font-semibold tracking-tight text-white">
            Set pickup location
          </h2>
        </div>

        <div className="uber-surface relative flex items-center h-12 rounded-xl focus-within:border-[#FF2D78]/60 transition-colors">
          <Search
            className="ml-3.5 h-4 w-4 text-[#FF2D78] shrink-0"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Enter street, building, or landmark"
            className="h-full w-full min-w-0 bg-transparent px-3 text-[15px] text-white placeholder-zinc-400 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="mr-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onUseCurrentGps}
          disabled={locatingGps}
          className="mt-3 flex min-h-[56px] w-full items-center gap-3 rounded-xl px-2 text-left transition-colors hover:bg-white/[0.05] disabled:opacity-50 cursor-pointer"
        >
          <div className="uber-surface flex h-10 w-10 items-center justify-center rounded-full shrink-0">
            {locatingGps ? (
              <ResqPinLoaderMark width={24} height={27} tone="dark" />
            ) : (
              <Crosshair className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-[15px] font-medium text-white">
              {locatingGps ? 'Finding your location…' : 'Use current location'}
            </p>
            <p className="text-[12.5px] text-zinc-400">
              Locate pickup via device GPS
            </p>
          </div>
        </button>

        {gpsError && (
          <p role="alert" className="mt-2 px-2 text-[13px] text-red-400">
            {gpsError}
          </p>
        )}

        {(error || detailError) && (
          <div
            role="alert"
            className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-red-950/50 border border-red-500/30 px-3.5 py-1.5 text-[13px] text-red-200"
          >
            <span>{detailError || 'Unable to load address suggestions.'}</span>
            {error && (
              <button
                type="button"
                onClick={retry}
                className="inline-flex min-h-[44px] shrink-0 items-center px-2 font-semibold text-white underline cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        )}

        {isLoading && (
          <div className="mt-4 flex items-center gap-2 px-2 text-[13px] text-zinc-400" role="status">
            <ResqPinLoaderMark width={20} height={22} tone="dark" />
            <span>Searching…</span>
          </div>
        )}

        {!isLoading &&
          !error &&
          !detailError &&
          query.trim().length >= 3 &&
          suggestions.length === 0 && (
            <div className="resq-fade-in mt-3 rounded-xl border border-white/10 bg-[#1B1B1E] px-4 py-4 text-center">
              <p className="text-[13.5px] font-medium text-white">
                No matching locations found
              </p>
              <p className="mt-1 text-[12px] text-zinc-400">
                Try a nearby landmark, street name, or tap Use current location above.
              </p>
            </div>
          )}

        {suggestions.length > 0 && (
          <ul className="resq-fade-up no-scrollbar mt-2 flex-1 overflow-y-auto divide-y divide-white/[0.06] border-t border-white/[0.08]">
            {suggestions.map((suggestion, index) => {
              const pred = suggestion.placePrediction;
              if (!pred) return null;
              const id = pred.placeId || `${pred.text.text}-${index}`;
              const main = pred.mainText?.text || pred.text.text;
              const secondary = pred.secondaryText?.text || '';
              const isPicking = selectingId === id;
              return (
                <li key={id}>
                  <button
                    type="button"
                    disabled={Boolean(selectingId)}
                    onClick={() => void handlePickSuggestion(suggestion)}
                    className="flex min-h-[60px] w-full items-center gap-3 px-2 py-2.5 text-left transition-colors hover:bg-white/[0.05] active:bg-white/[0.08] disabled:opacity-60 cursor-pointer"
                  >
                    <div className="uber-surface flex h-9 w-9 items-center justify-center rounded-full shrink-0">
                      {isPicking ? (
                        <ResqPinLoaderMark width={22} height={25} tone="dark" />
                      ) : (
                        <MapPin className="h-4 w-4 text-zinc-300" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14.5px] font-medium text-white">
                        {main}
                      </p>
                      {secondary && (
                        <p className="truncate text-[12.5px] text-zinc-400">
                          {secondary}
                        </p>
                      )}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};
