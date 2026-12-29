import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  RenderingType,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { signOut, type User } from 'firebase/auth';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  LogOut,
  Navigation,
  PhoneCall,
  Power,
  Radio,
  ShieldCheck,
  Truck,
  UserCheck,
} from 'lucide-react';
import { auth } from '../firebase';
import { updateDispatchLifecycle } from '../services/dispatchService';
import {
  getDriverCompletedTrips,
  getDriverOnlineState,
  getSharedDriverDispatches,
  recordDriverCompletedTrip,
  setDriverOnlineState,
  subscribeSharedDriverDispatches,
  updateSharedDriverDispatch,
  type CompletedDriverTrip,
  type DriverTripStage,
  type SharedDriverDispatch,
} from '../services/portalRole';
import type { UserPrivateProfile } from '../services/userProfileService';
import type { AmbulanceTierId, LatLngPoint } from '../types/dispatch';
import { BrandHeader } from './BrandHeader';
import { DriverGlobeMap, type GlobeDispatchMarker } from './DriverGlobeMap';
import { HtmlMapMarker } from './HtmlMapMarker';

interface DriverDashboardScreenProps {
  user: User;
  profile: UserPrivateProfile | null;
  onSwitchToUserMode: () => void;
}

type DriverTab = 'requests' | 'trips';

const DRIVER_UNIT_COORDS: LatLngPoint = { lat: 18.5204, lng: 73.8567 };

const DRIVER_COCKPIT_STYLES = `
@keyframes resqDriverCountdown {
  from {
    transform: scaleX(1);
  }
  to {
    transform: scaleX(0);
  }
}
@keyframes resqDriverPingRing {
  0% {
    transform: scale(0.85);
    opacity: 0.72;
  }
  75% {
    opacity: 0.18;
  }
  100% {
    transform: scale(2.45);
    opacity: 0;
  }
}
@keyframes resqDriverRadarExpand {
  0% {
    transform: scale(0.55);
    opacity: 0.55;
  }
  70% {
    opacity: 0.18;
  }
  100% {
    transform: scale(2.6);
    opacity: 0;
  }
}
@keyframes resqDriverTrafficDrift {
  0% {
    opacity: 0.18;
    transform: translate3d(0, 0, 0);
  }
  50% {
    opacity: 0.55;
    transform: translate3d(18px, 0, 0);
  }
  100% {
    opacity: 0.18;
    transform: translate3d(36px, 0, 0);
  }
}
@keyframes resqDriverPrismSpin {
  from {
    transform: translate(-50%, -50%) rotate(0deg);
  }
  to {
    transform: translate(-50%, -50%) rotate(360deg);
  }
}
@keyframes resqDriverRoutePulse {
  0% {
    stroke-dashoffset: 18;
    opacity: 0;
  }
  15% {
    opacity: 0.92;
  }
  75% {
    opacity: 0.85;
  }
  92%,
  100% {
    stroke-dashoffset: -102;
    opacity: 0;
  }
}
.resq-driver-countdown-bar {
  transform-origin: left center;
  animation: resqDriverCountdown 15s linear forwards;
  will-change: transform;
}
.resq-driver-ping-ring {
  animation: resqDriverPingRing 2.1s cubic-bezier(0.16, 1, 0.3, 1) infinite;
  will-change: transform, opacity;
}
.resq-driver-radar-ring {
  animation: resqDriverRadarExpand 3.4s cubic-bezier(0.16, 1, 0.3, 1) infinite;
  transform-box: fill-box;
  transform-origin: center;
  will-change: transform, opacity;
}
.resq-driver-traffic-dot {
  animation: resqDriverTrafficDrift 7.5s ease-in-out infinite alternate;
  will-change: transform, opacity;
}
.resq-driver-prism-spin {
  animation: resqDriverPrismSpin 14s linear infinite;
  will-change: transform;
}
.resq-driver-route-pulse {
  animation: resqDriverRoutePulse 3.2s linear infinite;
  will-change: stroke-dashoffset, opacity;
}
@media (prefers-reduced-motion: reduce) {
  .resq-driver-countdown-bar {
    animation: none !important;
    transform: scaleX(1) !important;
  }
  .resq-driver-ping-ring,
  .resq-driver-radar-ring {
    animation: none !important;
    opacity: 0 !important;
  }
  .resq-driver-traffic-dot,
  .resq-driver-route-pulse {
    animation: none !important;
  }
  .resq-driver-prism-spin {
    animation: none !important;
    transform: translate(-50%, -50%) rotate(-24deg) !important;
  }
}
`;

const DRIVER_MAP_PRISM_GRADIENT =
  'conic-gradient(from 0deg, rgba(255,255,255,0.14) 0deg, transparent 28deg, rgba(56,189,248,0.68) 72deg, #38BDF8 90deg, #FFFFFF 106deg, rgba(225,25,32,0.72) 124deg, transparent 154deg, rgba(255,255,255,0.14) 196deg, rgba(56,189,248,0.62) 248deg, #38BDF8 266deg, #FFFFFF 282deg, rgba(225,25,32,0.72) 304deg, transparent 336deg, rgba(255,255,255,0.14) 360deg)';

const DARK_CITY_BLOCKS: ReadonlyArray<{ x: number; y: number; w: number; h: number; fill: string }> = [
  { x: 10, y: 8, w: 44, h: 20, fill: '#151A22' },
  { x: 68, y: 8, w: 72, h: 20, fill: '#191F29' },
  { x: 154, y: 8, w: 72, h: 20, fill: '#1D2430' },
  { x: 240, y: 8, w: 64, h: 20, fill: '#151A22' },
  { x: 318, y: 8, w: 34, h: 20, fill: '#191F29' },
  { x: 10, y: 40, w: 44, h: 32, fill: '#191F29' },
  { x: 68, y: 40, w: 72, h: 32, fill: '#1D2430' },
  { x: 154, y: 40, w: 72, h: 32, fill: '#151A22' },
  { x: 240, y: 40, w: 64, h: 32, fill: '#212936' },
  { x: 318, y: 40, w: 34, h: 32, fill: '#151A22' },
  { x: 10, y: 84, w: 44, h: 28, fill: '#1D2430' },
  { x: 68, y: 84, w: 72, h: 28, fill: '#151A22' },
  { x: 154, y: 84, w: 72, h: 28, fill: '#191F29' },
  { x: 240, y: 84, w: 64, h: 28, fill: '#151A22' },
  { x: 318, y: 84, w: 34, h: 28, fill: '#1D2430' },
  { x: 10, y: 124, w: 44, h: 20, fill: '#151A22' },
  { x: 68, y: 124, w: 72, h: 20, fill: '#191F29' },
  { x: 154, y: 124, w: 72, h: 20, fill: '#1D2430' },
  { x: 240, y: 124, w: 64, h: 20, fill: '#191F29' },
  { x: 318, y: 124, w: 34, h: 20, fill: '#151A22' },
];

const TIER_BADGE_META: Record<
  AmbulanceTierId,
  { short: string; label: string; badgeClass: string }
> = {
  bls: {
    short: 'BLS',
    label: 'Basic Support',
    badgeClass: 'bg-sky-50/90 text-sky-800 border-sky-200/90',
  },
  als: {
    short: 'Cardiac ALS',
    label: 'Cardiac ALS',
    badgeClass: 'bg-red-50/90 text-[#B91C1C] border-red-200/90',
  },
  icu: {
    short: 'ICU',
    label: 'Critical ICU',
    badgeClass: 'bg-[#0F172A] text-white border-slate-800',
  },
};

const TRIP_STEPS: ReadonlyArray<{
  stage: Exclude<DriverTripStage, 'completed'>;
  statusTitle: string;
  actionLabel: string;
  nextStage: DriverTripStage;
}> = [
  {
    stage: 'accepted',
    statusTitle: 'Dispatch accepted · Ready to roll',
    actionLabel: 'Navigate to Pickup',
    nextStage: 'en_route',
  },
  {
    stage: 'en_route',
    statusTitle: 'Navigating to pickup point',
    actionLabel: 'I Have Arrived',
    nextStage: 'arrived',
  },
  {
    stage: 'arrived',
    statusTitle: 'Arrived at pickup location',
    actionLabel: 'Patient Onboard',
    nextStage: 'onboard',
  },
  {
    stage: 'onboard',
    statusTitle: 'Patient onboard · En route to hospital',
    actionLabel: 'Complete Trip',
    nextStage: 'completed',
  },
];

function createStandbyQueue(): SharedDriverDispatch[] {
  const seed = Date.now().toString(36);
  const now = Date.now();
  return [
    {
      id: `dsp_standby_als_${seed}`,
      uid: 'standby_demo',
      tier: 'als',
      unitCode: 'ALS-04',
      vehiclePlate: 'MH 01 EM 4092',
      pickupLabel: 'Gate 3, Lotus Business Park, Andheri West',
      pickupLat: 19.1364,
      pickupLng: 72.8296,
      hospitalName: 'Kokilaben Dhirubhai Ambani Hospital',
      hospitalAddress: 'Rao Saheb Achutrao Patwardhan Marg, Four Bungalows',
      patientName: 'Aarav Mehta',
      patientPhone: '+91 9820411290',
      bloodGroup: 'O+',
      emergencyContact: 'Neha Mehta',
      distanceKm: 1.8,
      etaMinutes: 5,
      fareAmount: 2400,
      fareLabel: '₹2,400',
      status: 'searching',
      driverAccepted: false,
      driverSkipped: false,
      createdAtMs: now,
      isSimulated: true,
    },
    {
      id: `dsp_standby_icu_${seed}`,
      uid: 'standby_demo',
      tier: 'icu',
      unitCode: 'ALS-04',
      vehiclePlate: 'MH 01 EM 4092',
      pickupLabel: 'Lane 7, Koregaon Park, Pune',
      pickupLat: 18.5362,
      pickupLng: 73.8939,
      hospitalName: 'Ruby Hall Clinic',
      hospitalAddress: '40 Sassoon Road, Sangamvadi, Pune',
      patientName: 'Priya Kulkarni',
      patientPhone: '+91 9823011482',
      bloodGroup: 'B+',
      emergencyContact: 'Siddharth Kulkarni',
      distanceKm: 3.1,
      etaMinutes: 8,
      fareAmount: 4200,
      fareLabel: '₹4,200',
      status: 'searching',
      driverAccepted: false,
      driverSkipped: false,
      createdAtMs: now + 1,
      isSimulated: true,
    },
    {
      id: `dsp_standby_bls_${seed}`,
      uid: 'standby_demo',
      tier: 'bls',
      unitCode: 'ALS-04',
      vehiclePlate: 'MH 01 EM 4092',
      pickupLabel: '100 Feet Road, Indiranagar, Bengaluru',
      pickupLat: 12.9784,
      pickupLng: 77.6408,
      hospitalName: 'Manipal Hospital Old Airport Road',
      hospitalAddress: '98 HAL Old Airport Road, Bengaluru',
      patientName: 'Rohan Nair',
      patientPhone: '+91 9845019283',
      bloodGroup: 'A+',
      emergencyContact: 'Meera Nair',
      distanceKm: 1.4,
      etaMinutes: 4,
      fareAmount: 1200,
      fareLabel: '₹1,200',
      status: 'searching',
      driverAccepted: false,
      driverSkipped: false,
      createdAtMs: now + 2,
      isSimulated: true,
    },
  ];
}

function formatClockTime(ms: number): string {
  try {
    return new Date(ms).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Today';
  }
}

function sanitizeTelHref(rawPhone: string): string {
  const digits = rawPhone.replace(/[^\d+]/g, '');
  return digits.length >= 6 ? `tel:${digits}` : 'tel:112';
}

function buildGoogleMapsNavUrl(trip: SharedDriverDispatch, stepIndex: number): string {
  const target =
    stepIndex < 3
      ? `${trip.pickupLat},${trip.pickupLng}`
      : `${trip.hospitalName}${trip.hospitalAddress ? `, ${trip.hospitalAddress}` : ''}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(target)}&travelmode=driving`;
}

// Lightweight Google Maps street polyline renderer (strictly #38BDF8 electric blue, zero pink/orange)
const DriverStreetPolyline: React.FC<{
  origin: LatLngPoint;
  destination: LatLngPoint;
}> = ({ origin, destination }) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polyRef = useRef<google.maps.Polyline | null>(null);

  useEffect(() => {
    if (!map || !routesLib) return;
    let cancelled = false;

    const service = new routesLib.DirectionsService();
    service.route(
      {
        origin,
        destination,
        travelMode: google.maps.TravelMode.DRIVING,
      },
      (result, status) => {
        if (cancelled) return;
        if (polyRef.current) {
          polyRef.current.setMap(null);
          polyRef.current = null;
        }
        const route = result?.routes?.[0];
        if (status === google.maps.DirectionsStatus.OK && route) {
          const path = route.overview_path ?? [];
          polyRef.current = new google.maps.Polyline({
            path,
            strokeColor: '#38BDF8',
            strokeOpacity: 0.94,
            strokeWeight: 4.5,
            map,
          });
          if (route.bounds) {
            map.fitBounds(route.bounds, { top: 44, bottom: 56, left: 32, right: 32 });
          }
        } else {
          // Straight fallback segment if Directions quota is unavailable
          polyRef.current = new google.maps.Polyline({
            path: [origin, destination],
            strokeColor: '#38BDF8',
            strokeOpacity: 0.8,
            strokeWeight: 3.5,
            map,
          });
          const bounds = new google.maps.LatLngBounds();
          bounds.extend(origin);
          bounds.extend(destination);
          map.fitBounds(bounds, { top: 48, bottom: 58, left: 36, right: 36 });
        }
      }
    );

    return () => {
      cancelled = true;
      if (polyRef.current) {
        polyRef.current.setMap(null);
        polyRef.current = null;
      }
    };
  }, [map, routesLib, origin.lat, origin.lng, destination.lat, destination.lng]);

  return null;
};

interface DriverStreetMapCardProps {
  trip: SharedDriverDispatch;
  stepIndex: number;
  unitCode: string;
}

const DriverStreetMapCard: React.FC<DriverStreetMapCardProps> = ({
  trip,
  stepIndex,
  unitCode,
}) => {
  const mapGlowFilterId = useId();
  const googleMapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const targetPoint: LatLngPoint = useMemo(
    () => ({
      lat: trip.pickupLat,
      lng: trip.pickupLng,
    }),
    [trip.pickupLat, trip.pickupLng]
  );

  // Offset unit origin slightly nearby on street level when destination is Mumbai/Bengaluru/Pune
  const unitStreetOrigin: LatLngPoint = useMemo(
    () => ({
      lat: trip.pickupLat - 0.012,
      lng: trip.pickupLng - 0.011,
    }),
    [trip.pickupLat, trip.pickupLng]
  );

  const navUrl = useMemo(() => buildGoogleMapsNavUrl(trip, stepIndex), [trip, stepIndex]);

  return (
    <section
      aria-label="Live street-level Google Maps route preview"
      className="resq-fade-up lg:col-span-6 rounded-[26px] p-[4px]"
      style={{
        background:
          'linear-gradient(145deg, rgba(255,255,255,0.58) 0%, rgba(30,41,59,0.18) 44%, rgba(15,23,42,0.34) 100%)',
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
        border: '1px solid rgba(255,255,255,0.62)',
        boxShadow:
          '0 14px 32px -10px rgba(15,23,42,0.28), inset 0 1px 0 rgba(255,255,255,0.7)',
      }}
    >
      <div className="relative overflow-hidden rounded-[22px] bg-[#0D1117] p-[2px]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ opacity: 0.55 }}
        >
          <div
            className="resq-driver-prism-spin"
            style={{
              position: 'absolute',
              left: '50%',
              top: '50%',
              width: '155%',
              minWidth: '520px',
              aspectRatio: '1 / 1',
              background: DRIVER_MAP_PRISM_GRADIENT,
            }}
          />
        </div>

        <div
          className="relative z-10 overflow-hidden rounded-[20px] bg-[#080A0E] text-white"
          style={{
            boxShadow:
              'inset 0 0 0 1px rgba(255,255,255,0.12), inset 0 1px 0 rgba(255,255,255,0.2)',
          }}
        >
          {/* Street-Level Map Viewport */}
          <div className="relative h-[220px] sm:h-[250px] w-full overflow-hidden">
            {googleMapsApiKey ? (
              <APIProvider
                apiKey={googleMapsApiKey}
                libraries={['routes']}
                language="en"
                region="IN"
              >
                <GoogleMap
                  defaultCenter={targetPoint}
                  defaultZoom={14}
                  colorScheme="DARK"
                  renderingType={RenderingType.RASTER}
                  gestureHandling="greedy"
                  disableDefaultUI={true}
                  clickableIcons={false}
                  backgroundColor="#07090E"
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  style={{ width: '100%', height: '100%', backgroundColor: '#07090E' }}
                >
                  <DriverStreetPolyline
                    origin={unitStreetOrigin}
                    destination={targetPoint}
                  />
                  <HtmlMapMarker position={unitStreetOrigin} zIndex={90}>
                    <div className="flex items-center gap-1 rounded-full border border-white/40 bg-[#0B0F17]/95 px-2 py-0.5 text-[10px] font-bold text-white shadow-md">
                      <span className="h-2 w-2 rounded-full bg-[#10B981]" />
                      <span>{unitCode}</span>
                    </div>
                  </HtmlMapMarker>
                  <HtmlMapMarker position={targetPoint} zIndex={100}>
                    <div className="flex h-5 w-5 items-center justify-center rounded-full bg-[#E11920]/25">
                      <div className="h-3 w-3 rounded-full border-2 border-white bg-[#E11920] shadow-md" />
                    </div>
                  </HtmlMapMarker>
                </GoogleMap>
              </APIProvider>
            ) : (
              /* Crisp Street-Level Tactical SVG Fallback when Maps key is not present */
              <svg
                viewBox="0 0 360 150"
                preserveAspectRatio="xMidYMid slice"
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full"
              >
                <defs>
                  <filter
                    id={mapGlowFilterId}
                    filterUnits="userSpaceOnUse"
                    x="-40"
                    y="-40"
                    width="440"
                    height="230"
                  >
                    <feGaussianBlur stdDeviation="1.4" />
                  </filter>
                </defs>
                <rect width="360" height="150" fill="#07090E" />
                {DARK_CITY_BLOCKS.map((block, idx) => (
                  <rect
                    key={idx}
                    x={block.x}
                    y={block.y}
                    width={block.w}
                    height={block.h}
                    rx="2"
                    fill={block.fill}
                  />
                ))}
                <path
                  d="M 52 108 Q 145 96 196 64 T 308 42"
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="7.5"
                  strokeOpacity="0.25"
                  strokeLinecap="round"
                  filter={`url(#${mapGlowFilterId})`}
                />
                <path
                  d="M 52 108 Q 145 96 196 64 T 308 42"
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
                <path
                  d="M 52 108 Q 145 96 196 64 T 308 42"
                  fill="none"
                  stroke="#E0F2FE"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  pathLength={100}
                  strokeDasharray="16 84"
                  className="resq-driver-route-pulse"
                />
                {(() => {
                  const markerCoords = [
                    { x: 64, y: 106 },
                    { x: 162, y: 80 },
                    { x: 224, y: 54 },
                    { x: 284, y: 45 },
                  ][stepIndex] ?? { x: 64, y: 106 };
                  return (
                    <g transform={`translate(${markerCoords.x}, ${markerCoords.y})`}>
                      <circle r="14" fill="rgba(225,25,32,0.3)" />
                      <circle
                        r="7"
                        fill="#E11920"
                        stroke="#FFFFFF"
                        strokeWidth="2.2"
                      />
                    </g>
                  );
                })()}
                <g transform="translate(308, 42)">
                  <circle r="11" fill="rgba(56,189,248,0.26)" />
                  <circle
                    r="5.5"
                    fill="#38BDF8"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                  />
                </g>
              </svg>
            )}

            {/* Top HUD Pills */}
            <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/75 px-3 py-1 text-[12px] font-semibold text-sky-300 backdrop-blur-sm">
                <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="tabular-nums">
                  {trip.distanceKm} km · {trip.etaMinutes} min
                </span>
              </span>
              <span className="rounded-full border border-white/15 bg-black/75 px-3 py-1 text-[12px] font-bold tabular-nums text-white backdrop-blur-sm">
                {trip.fareLabel}
              </span>
            </div>

            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#080A0E] via-[#080A0E]/65 to-transparent"
            />
          </div>

          {/* Street Target Footer + One-Tap Open in Google Maps Navigation */}
          <div className="relative z-20 flex flex-col gap-3 border-t border-white/10 bg-[#080A0E] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                {stepIndex < 3 ? 'Street pickup target' : 'Hospital drop-off'}
              </p>
              <p className="truncate text-[14.5px] font-bold text-white">
                {stepIndex < 3 ? trip.pickupLabel : trip.hospitalName}
              </p>
            </div>

            <a
              href={navUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-4 text-[13px] font-bold text-[#0F172A] shadow-md transition-transform hover:bg-slate-100 active:scale-[0.97] whitespace-nowrap"
            >
              <span>Open in Google Maps</span>
              <ExternalLink className="h-4 w-4 text-[#059669]" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
};

export const DriverDashboardScreen: React.FC<DriverDashboardScreenProps> = ({
  user,
  profile,
  onSwitchToUserMode,
}) => {
  const [activeTab, setActiveTab] = useState<DriverTab>('requests');
  const [isOnline, setIsOnline] = useState<boolean>(() => getDriverOnlineState());
  const [sharedDispatches, setSharedDispatches] = useState<SharedDriverDispatch[]>(
    () => getSharedDriverDispatches()
  );
  const [standbyQueue, setStandbyQueue] = useState<SharedDriverDispatch[]>([]);
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [completedTrips, setCompletedTrips] = useState<CompletedDriverTrip[]>(() =>
    getDriverCompletedTrips()
  );
  const [tripToast, setTripToast] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [isHeaderScrolled, setIsHeaderScrolled] = useState(false);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const unitCode = 'ALS-04';
  const vehiclePlate = 'MH 01 EM 4092';
  const driverName = (profile?.fullName || user.displayName || 'Driver Unit').trim();

  useEffect(() => {
    const syncList = (items: SharedDriverDispatch[]) => {
      setSharedDispatches(items);
    };
    syncList(getSharedDriverDispatches());
    return subscribeSharedDriverDispatches(syncList);
  }, []);

  useEffect(() => {
    setDriverOnlineState(isOnline);
  }, [isOnline]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Derive active accepted trip (real user dispatch or standby demo dispatch)
  const activeTrip = useMemo(() => {
    const liveAccepted = sharedDispatches.find(
      (d) =>
        d.driverAccepted &&
        d.status !== 'completed' &&
        d.status !== 'cancelled' &&
        d.driverStage !== 'completed'
    );
    if (liveAccepted) return liveAccepted;
    const standbyAccepted = standbyQueue.find(
      (d) => d.driverAccepted && d.driverStage !== 'completed'
    );
    return standbyAccepted ?? null;
  }, [sharedDispatches, standbyQueue]);

  // All non-skipped pending requests available on the 3D Globe Radar
  const availableRequests = useMemo(() => {
    if (!isOnline || activeTrip) return [];
    const livePending = sharedDispatches.filter(
      (d) =>
        !d.driverAccepted &&
        !d.driverSkipped &&
        d.status !== 'completed' &&
        d.status !== 'cancelled'
    );
    const standbyPending = standbyQueue.filter(
      (d) => !d.driverAccepted && !d.driverSkipped
    );
    return [...livePending, ...standbyPending];
  }, [activeTrip, isOnline, sharedDispatches, standbyQueue]);

  // Currently focused incoming request card (respects globe pill selection)
  const incomingRequest = useMemo(() => {
    if (availableRequests.length === 0) return null;
    if (selectedRequestId) {
      const matched = availableRequests.find((r) => r.id === selectedRequestId);
      if (matched) return matched;
    }
    return availableRequests[0];
  }, [availableRequests, selectedRequestId]);

  // Keep selectedRequestId synchronized with available queue
  useEffect(() => {
    if (availableRequests.length === 0) {
      if (selectedRequestId !== null) setSelectedRequestId(null);
      return;
    }
    if (!selectedRequestId || !availableRequests.some((r) => r.id === selectedRequestId)) {
      setSelectedRequestId(availableRequests[0].id);
    }
  }, [availableRequests, selectedRequestId]);

  // When Online with no real user request queued yet, surface nearby radar dispatches
  useEffect(() => {
    if (!isOnline || activeTrip) return;
    const hasPendingLive = sharedDispatches.some(
      (d) =>
        !d.driverAccepted &&
        !d.driverSkipped &&
        d.status !== 'completed' &&
        d.status !== 'cancelled'
    );
    if (hasPendingLive || standbyQueue.length > 0) return;

    const timer = window.setTimeout(() => {
      setStandbyQueue(createStandbyQueue());
    }, 550);

    return () => window.clearTimeout(timer);
  }, [activeTrip, isOnline, sharedDispatches, standbyQueue.length]);

  const globeMarkers: GlobeDispatchMarker[] = useMemo(
    () =>
      availableRequests.map((req) => ({
        id: req.id,
        lat: req.pickupLat,
        lng: req.pickupLng,
        tier: req.tier,
        fareLabel: req.fareLabel,
        etaMinutes: req.etaMinutes,
        title: req.pickupLabel,
        isLive: !req.isSimulated,
      })),
    [availableRequests]
  );

  const showToastMessage = useCallback((msg: string) => {
    setTripToast(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setTripToast(null);
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  const handleToggleOnline = () => {
    setIsOnline((prev) => {
      const next = !prev;
      if (!next && !activeTrip) {
        setStandbyQueue([]);
        setSelectedRequestId(null);
      }
      return next;
    });
  };

  const handleAcceptDispatch = (req: SharedDriverDispatch) => {
    if (req.isSimulated) {
      setStandbyQueue((prev) =>
        prev.map((item) =>
          item.id === req.id
            ? {
                ...item,
                status: 'assigned',
                driverAccepted: true,
                driverStage: 'accepted',
              }
            : item
        )
      );
      return;
    }

    const updatedList = updateSharedDriverDispatch(req.id, (prev) => ({
      ...prev,
      status: 'assigned',
      driverAccepted: true,
      driverSkipped: false,
      driverStage: 'accepted',
    }));
    setSharedDispatches(updatedList);

    if (req.uid === user.uid) {
      updateDispatchLifecycle(user.uid, req.id, {
        status: 'assigned',
        unitCode,
        vehiclePlate,
      }).catch(() => {});
    }
  };

  const handleSkipDispatch = (req: SharedDriverDispatch) => {
    if (req.isSimulated) {
      setStandbyQueue((prev) =>
        prev.map((item) =>
          item.id === req.id ? { ...item, driverSkipped: true } : item
        )
      );
      return;
    }
    const updatedList = updateSharedDriverDispatch(req.id, (prev) => ({
      ...prev,
      driverSkipped: true,
    }));
    setSharedDispatches(updatedList);
  };

  const handleAdvanceTripStage = (trip: SharedDriverDispatch) => {
    const currentStage = trip.driverStage ?? 'accepted';
    const currentStep =
      TRIP_STEPS.find((s) => s.stage === currentStage) ?? TRIP_STEPS[0];
    const nextStage = currentStep.nextStage;

    if (nextStage === 'completed') {
      const completedRecord: CompletedDriverTrip = {
        id: trip.id,
        tier: trip.tier,
        unitCode: trip.unitCode || unitCode,
        pickupLabel: trip.pickupLabel,
        hospitalName: trip.hospitalName,
        patientName: trip.patientName,
        distanceKm: trip.distanceKm,
        fareAmount: trip.fareAmount,
        fareLabel: trip.fareLabel,
        completedAtMs: Date.now(),
      };
      setCompletedTrips(recordDriverCompletedTrip(completedRecord));

      if (trip.isSimulated) {
        setStandbyQueue((prev) => prev.filter((item) => item.id !== trip.id));
      } else {
        const updatedList = updateSharedDriverDispatch(trip.id, (prev) => ({
          ...prev,
          status: 'completed',
          driverStage: 'completed',
        }));
        setSharedDispatches(updatedList);
        if (trip.uid === user.uid) {
          updateDispatchLifecycle(user.uid, trip.id, {
            status: 'completed',
            etaSeconds: 0,
            completedAt: Date.now(),
          }).catch(() => {});
        }
      }

      showToastMessage(`Trip completed · ${trip.fareLabel} added to today's earnings`);
      return;
    }

    const mappedFirestoreStatus: 'assigned' | 'en_route' | 'arrived' =
      nextStage === 'en_route'
        ? 'en_route'
        : nextStage === 'arrived' || nextStage === 'onboard'
          ? 'arrived'
          : 'assigned';

    if (trip.isSimulated) {
      setStandbyQueue((prev) =>
        prev.map((item) =>
          item.id === trip.id
            ? {
                ...item,
                status: mappedFirestoreStatus,
                driverStage: nextStage,
              }
            : item
        )
      );
    } else {
      const updatedList = updateSharedDriverDispatch(trip.id, (prev) => ({
        ...prev,
        status: mappedFirestoreStatus,
        driverStage: nextStage,
      }));
      setSharedDispatches(updatedList);
      if (trip.uid === user.uid) {
        updateDispatchLifecycle(user.uid, trip.id, {
          status: mappedFirestoreStatus,
          etaSeconds:
            nextStage === 'arrived' || nextStage === 'onboard' ? 0 : trip.etaMinutes * 60,
        }).catch(() => {});
      }
    }
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut(auth);
    } finally {
      setSigningOut(false);
    }
  };

  const todayStats = useMemo(() => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const startMs = startOfDay.getTime();
    const todayTrips = completedTrips.filter((t) => t.completedAtMs >= startMs);
    const totalFare = todayTrips.reduce((sum, t) => sum + t.fareAmount, 0);
    return {
      count: todayTrips.length,
      earningsLabel: `₹${totalFare.toLocaleString('en-IN')}`,
    };
  }, [completedTrips]);

  const activeStepMeta = useMemo(() => {
    if (!activeTrip) return null;
    const stage = activeTrip.driverStage ?? 'accepted';
    const index = TRIP_STEPS.findIndex((s) => s.stage === stage);
    return {
      index: index >= 0 ? index : 0,
      step: TRIP_STEPS[index >= 0 ? index : 0],
    };
  }, [activeTrip]);

  return (
    <div className="resq-fade-in relative flex h-full w-full flex-col overflow-hidden bg-[#CFD8E3] bg-[linear-gradient(180deg,#CFD8E3_0%,#DDE4EE_55%,#C8D3E0_100%)] text-[#0F172A]">
      <style>{DRIVER_COCKPIT_STYLES}</style>

      {/* Living Mini-City Backdrop: soft slate-mist city blocks, arterial roads, traffic dots, and ALS-04 radar ping */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden [mask-image:linear-gradient(to_bottom,rgba(0,0,0,0.92)_0%,rgba(0,0,0,0.58)_46%,rgba(0,0,0,0.16)_78%,transparent_96%)] [-webkit-mask-image:linear-gradient(to_bottom,rgba(0,0,0,0.92)_0%,rgba(0,0,0,0.58)_46%,rgba(0,0,0,0.16)_78%,transparent_96%)]"
      >
        <svg
          viewBox="0 0 1200 760"
          preserveAspectRatio="xMidYMin slice"
          className="h-full w-full"
          xmlns="http://www.w3.org/2000/svg"
        >
          <g fill="rgba(15, 23, 42, 0.042)" stroke="rgba(255, 255, 255, 0.28)" strokeWidth="1">
            <rect x="34" y="42" width="118" height="72" rx="10" />
            <rect x="174" y="34" width="142" height="80" rx="10" />
            <rect x="344" y="48" width="108" height="66" rx="10" />
            <rect x="480" y="36" width="164" height="78" rx="12" />
            <rect x="676" y="44" width="128" height="70" rx="10" />
            <rect x="832" y="38" width="148" height="76" rx="10" />
            <rect x="1008" y="46" width="146" height="68" rx="10" />

            <rect x="42" y="148" width="110" height="94" rx="12" />
            <rect x="174" y="148" width="142" height="94" rx="12" />
            <rect x="344" y="148" width="108" height="94" rx="12" />
            <rect x="480" y="148" width="164" height="94" rx="12" />
            <rect x="676" y="148" width="128" height="94" rx="12" />
            <rect x="832" y="148" width="148" height="94" rx="12" />
            <rect x="1008" y="148" width="146" height="94" rx="12" />

            <rect x="34" y="276" width="118" height="106" rx="12" />
            <rect x="174" y="276" width="142" height="106" rx="12" />
            <rect x="344" y="276" width="108" height="106" rx="12" />
            <rect x="480" y="276" width="164" height="106" rx="12" />
            <rect x="676" y="276" width="128" height="106" rx="12" />
            <rect x="832" y="276" width="148" height="106" rx="12" />
            <rect x="1008" y="276" width="146" height="106" rx="12" />

            <rect x="48" y="416" width="104" height="88" rx="10" />
            <rect x="174" y="416" width="142" height="88" rx="10" />
            <rect x="344" y="416" width="108" height="88" rx="10" />
            <rect x="480" y="416" width="164" height="88" rx="10" />
            <rect x="676" y="416" width="128" height="88" rx="10" />
            <rect x="832" y="416" width="148" height="88" rx="10" />
          </g>

          <g fill="rgba(5, 150, 105, 0.045)">
            <rect x="352" y="156" width="92" height="78" rx="10" />
            <rect x="840" y="284" width="132" height="90" rx="10" />
          </g>

          <g fill="none" strokeLinecap="round">
            <path
              d="M0 132H1200M0 260H1200M0 398H1200"
              stroke="rgba(255, 255, 255, 0.42)"
              strokeWidth="10"
            />
            <path
              d="M0 132H1200M0 260H1200M0 398H1200"
              stroke="rgba(15, 23, 42, 0.06)"
              strokeWidth="1.2"
              strokeDasharray="6 8"
            />
            <path
              d="M162 0V680M330 0V680M466 0V680M660 0V680M818 0V680M994 0V680"
              stroke="rgba(255, 255, 255, 0.36)"
              strokeWidth="8"
            />
            <path
              d="M162 0V680M330 0V680M466 0V680M660 0V680M818 0V680M994 0V680"
              stroke="rgba(15, 23, 42, 0.05)"
              strokeWidth="1"
            />
            <path
              d="M-40 330 Q 420 268 740 162 T 1240 88"
              stroke="rgba(56, 189, 248, 0.16)"
              strokeWidth="4.5"
            />
          </g>

          <g>
            <circle
              cx="236"
              cy="132"
              r="3.2"
              fill="#0F172A"
              className="resq-driver-traffic-dot"
            />
            <circle
              cx="536"
              cy="260"
              r="3.5"
              fill="#38BDF8"
              className="resq-driver-traffic-dot"
              style={{ animationDelay: '-2.6s' }}
            />
            <circle
              cx="742"
              cy="132"
              r="3"
              fill="#059669"
              className="resq-driver-traffic-dot"
              style={{ animationDelay: '-4.2s' }}
            />
          </g>

          <g transform="translate(818, 132)">
            <circle r="34" fill="rgba(225, 25, 32, 0.05)" />
            <circle
              r="18"
              fill="none"
              stroke={isOnline ? 'rgba(225, 25, 32, 0.42)' : 'rgba(100, 116, 139, 0.35)'}
              strokeWidth="1.5"
              className={isOnline ? 'resq-driver-radar-ring' : undefined}
            />
            <circle
              r="5.5"
              fill={isOnline ? '#E11920' : '#64748B'}
              stroke="#FFFFFF"
              strokeWidth="2"
            />
          </g>
        </svg>
      </div>

      {/* Scrollable Main Column + Sticky Header & Bottom Dock */}
      <main
        ref={mainScrollRef}
        onScroll={(e) => {
          setIsHeaderScrolled(e.currentTarget.scrollTop > 6);
        }}
        className="no-scrollbar relative z-10 flex flex-1 min-h-0 w-full flex-col overflow-x-hidden overflow-y-auto overscroll-y-contain"
      >
        {/* Sleek Frosted Glass Top Bar */}
        <header
          style={{
            backgroundColor: isHeaderScrolled
              ? 'rgba(221, 228, 238, 0.62)'
              : 'rgba(221, 228, 238, 0.36)',
            backdropFilter: 'blur(14px) saturate(150%)',
            WebkitBackdropFilter: 'blur(14px) saturate(150%)',
            borderBottom: '1px solid rgba(255, 255, 255, 0.6)',
            boxShadow: isHeaderScrolled
              ? '0 1px 0 rgba(15, 23, 42, 0.06), 0 10px 26px -12px rgba(15, 23, 42, 0.16)'
              : '0 4px 16px -12px rgba(15, 23, 42, 0.1)',
          }}
          className="sticky top-0 z-30 w-full shrink-0 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2.5 lg:pt-[max(1.1rem,env(safe-area-inset-top))] transition-[background-color,box-shadow] duration-200"
        >
          <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2.5 px-4 sm:px-6">
            <div className="flex items-center gap-2.5 min-w-0">
              <BrandHeader variant="light" size="prominent" />
              <span
                className="inline-flex items-center rounded-full border border-white/40 bg-[#0F172A]/85 px-2.5 py-0.5 text-[11px] font-bold tracking-[0.06em] tabular-nums text-white backdrop-blur-sm whitespace-nowrap"
                style={{
                  boxShadow:
                    'inset 0 1px 0 rgba(255,255,255,0.22), 0 3px 10px -3px rgba(15,23,42,0.28)',
                }}
              >
                {unitCode}
              </span>
            </div>

            <button
              type="button"
              onClick={handleToggleOnline}
              aria-pressed={isOnline}
              style={
                isOnline
                  ? {
                      background: 'linear-gradient(180deg, #059669 0%, #047857 100%)',
                      boxShadow:
                        'inset 0 1px 0 rgba(255,255,255,0.28), 0 8px 20px -5px rgba(5,150,105,0.52)',
                    }
                  : {
                      background: 'rgba(255, 255, 255, 0.78)',
                      boxShadow:
                        'inset 0 1px 0 rgba(255,255,255,0.9), 0 4px 12px -4px rgba(15,23,42,0.14)',
                    }
              }
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-2.5 rounded-full px-4 text-[13px] font-bold tracking-wide whitespace-nowrap transition-all duration-150 active:scale-[0.97] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#DDE4EE] ${
                isOnline
                  ? 'text-white border border-emerald-400/40 focus-visible:ring-[#059669]'
                  : 'border border-white/80 text-[#334155] backdrop-blur-md hover:bg-white focus-visible:ring-slate-900'
              }`}
            >
              <span className="relative flex h-2.5 w-2.5 items-center justify-center" aria-hidden="true">
                {isOnline && (
                  <span className="resq-driver-ping-ring absolute inset-0 rounded-full bg-emerald-200" />
                )}
                <span
                  className={`relative h-2.5 w-2.5 rounded-full ${
                    isOnline ? 'bg-white shadow-[0_0_6px_rgba(255,255,255,0.85)]' : 'bg-slate-400'
                  }`}
                />
              </span>
              <span>{isOnline ? 'Online' : 'Offline'}</span>
            </button>
          </div>
        </header>

        {/* Main Content Body */}
        <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-3.5 px-4 pt-3 pb-6 sm:px-6">
          {tripToast && (
            <div
              role="status"
              className="resq-fade-up flex items-center gap-2.5 rounded-2xl border border-emerald-200/90 bg-emerald-50/90 px-4 py-3 text-[13.5px] font-semibold text-emerald-950 shadow-[0_8px_20px_-8px_rgba(5,150,105,0.28)] backdrop-blur-md"
            >
              <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-[#059669]" aria-hidden="true" />
              <span>{tripToast}</span>
            </div>
          )}

          {activeTab === 'requests' ? (
            <>
              {/* Active Trip State — Seamless Street-Level Google Maps + Step Progression */}
              {activeTrip && activeStepMeta ? (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
                  <DriverStreetMapCard
                    trip={activeTrip}
                    stepIndex={activeStepMeta.index}
                    unitCode={unitCode}
                  />

                  {/* Right Column (Desktop) / Bottom (Mobile): Frosted Active Trip Controls */}
                  <section
                    aria-label="Active trip progress"
                    className="lg:col-span-6 rounded-[28px] p-[4px]"
                    style={{
                      background:
                        'linear-gradient(145deg, rgba(255,255,255,0.78) 0%, rgba(148,163,184,0.28) 52%, rgba(255,255,255,0.62) 100%)',
                      border: '1px solid rgba(255,255,255,0.72)',
                      boxShadow:
                        '0 16px 36px -14px rgba(15,23,42,0.18), inset 0 1px 0 rgba(255,255,255,0.82)',
                    }}
                  >
                    <div className="rounded-[24px] bg-white/92 p-5 backdrop-blur-xl">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11.5px] font-bold ${
                            TIER_BADGE_META[activeTrip.tier].badgeClass
                          }`}
                        >
                          {TIER_BADGE_META[activeTrip.tier].short}
                        </span>
                        <span className="rounded-full border border-slate-200/80 bg-slate-100/90 px-2.5 py-0.5 text-[12px] font-semibold tabular-nums text-[#475569]">
                          Step {activeStepMeta.index + 1} of 4
                        </span>
                      </div>

                      <div aria-hidden="true" className="mt-3 grid grid-cols-4 gap-1.5">
                        {TRIP_STEPS.map((stepItem, idx) => (
                          <div
                            key={stepItem.stage}
                            className={`h-2 rounded-full transition-colors ${
                              idx <= activeStepMeta.index
                                ? 'bg-[#E11920] shadow-[0_0_8px_rgba(225,25,32,0.35)]'
                                : 'bg-slate-200/85'
                            }`}
                          />
                        ))}
                      </div>

                      <h2 className="mt-4 font-[family-name:var(--font-display)] text-[19px] font-bold tracking-tight text-[#0F172A]">
                        {activeStepMeta.step.statusTitle}
                      </h2>

                      <div className="mt-4 space-y-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/90 p-4 shadow-[inset_0_1px_2px_rgba(15,23,42,0.04)]">
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[#64748B]">
                              Patient
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2">
                              <p className="truncate text-[16px] font-bold text-[#0F172A]">
                                {activeTrip.patientName}
                              </p>
                              {activeTrip.bloodGroup && activeTrip.bloodGroup !== 'Unknown' && (
                                <span className="inline-flex items-center rounded-full border border-red-200/80 bg-red-50 px-2 py-0.5 text-[11px] font-bold text-[#B91C1C]">
                                  Blood {activeTrip.bloodGroup}
                                </span>
                              )}
                            </div>
                          </div>

                          <a
                            href={sanitizeTelHref(activeTrip.patientPhone)}
                            aria-label={`Call ${activeTrip.patientName}`}
                            className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white transition-transform duration-150 hover:brightness-105 active:scale-[0.95]"
                            style={{
                              background:
                                'linear-gradient(180deg, #10B981 0%, #059669 55%, #047857 100%)',
                              boxShadow:
                                'inset 0 1px 0 rgba(255,255,255,0.34), 0 8px 18px -4px rgba(5,150,105,0.48)',
                            }}
                          >
                            <PhoneCall className="h-5 w-5" aria-hidden="true" />
                          </a>
                        </div>

                        <div className="border-t border-slate-200/80 pt-3">
                          <div className="flex items-stretch gap-3">
                            <div className="flex flex-col items-center py-1" aria-hidden="true">
                              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#E11920] ring-4 ring-red-500/15" />
                              <span className="my-1 w-px flex-1 border-l-2 border-dotted border-slate-300" />
                              <span className="h-2.5 w-2.5 shrink-0 rounded-[3px] bg-[#0F172A] ring-4 ring-slate-900/10" />
                            </div>
                            <div className="min-w-0 flex-1 space-y-2.5 text-[13.5px]">
                              <div>
                                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                                  Pickup
                                </p>
                                <p className="font-semibold leading-snug text-[#0F172A]">
                                  {activeTrip.pickupLabel}
                                </p>
                              </div>
                              <div>
                                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                                  Hospital Drop-off
                                </p>
                                <p className="font-semibold leading-snug text-[#0F172A]">
                                  {activeTrip.hospitalName}
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Single Big Trip Progression CTA */}
                      <button
                        type="button"
                        onClick={() => handleAdvanceTripStage(activeTrip)}
                        className="mt-4 flex min-h-[56px] w-full items-center justify-between rounded-2xl px-5 text-[16px] font-bold text-white transition-all duration-150 hover:brightness-110 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A] focus-visible:ring-offset-2"
                        style={{
                          background:
                            activeStepMeta.index === 3
                              ? 'linear-gradient(180deg, #059669 0%, #047857 100%)'
                              : 'linear-gradient(180deg, #0B0F17 0%, #161F30 100%)',
                          boxShadow:
                            activeStepMeta.index === 3
                              ? 'inset 0 1px 0 rgba(255,255,255,0.24), 0 12px 26px -6px rgba(5,150,105,0.4)'
                              : 'inset 0 1px 0 rgba(255,255,255,0.2), 0 12px 26px -6px rgba(15,23,42,0.32)',
                        }}
                      >
                        <span>{activeStepMeta.step.actionLabel}</span>
                        <ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true" />
                      </button>
                    </div>
                  </section>
                </div>
              ) : !isOnline ? (
                /* Offline State — Calm Double-Stepped Frosted Glass Card */
                <section
                  aria-label="Driver offline status"
                  className="mx-auto w-full max-w-2xl rounded-[30px] p-[4px]"
                  style={{
                    background:
                      'linear-gradient(145deg, rgba(255,255,255,0.78) 0%, rgba(148,163,184,0.26) 52%, rgba(255,255,255,0.62) 100%)',
                    border: '1px solid rgba(255,255,255,0.75)',
                    boxShadow:
                      '0 18px 40px -14px rgba(15,23,42,0.18), inset 0 1px 0 rgba(255,255,255,0.85)',
                  }}
                >
                  <div className="rounded-[26px] bg-white/88 p-6 sm:p-8 backdrop-blur-xl">
                    <div className="flex items-center justify-between gap-4">
                      <div className="relative flex h-20 w-24 items-center justify-center rounded-2xl border border-slate-200/80 bg-slate-50/90 shadow-[inset_0_1px_2px_rgba(15,23,42,0.05)]">
                        <svg
                          viewBox="0 0 96 68"
                          className="h-16 w-20"
                          fill="none"
                          aria-hidden="true"
                        >
                          <circle cx="48" cy="34" r="30" stroke="rgba(15,23,42,0.07)" strokeWidth="1" />
                          <circle cx="48" cy="34" r="20" stroke="rgba(15,23,42,0.10)" strokeWidth="1" strokeDasharray="3 3" />
                          <path
                            d="M16 40V27C16 24.8 17.8 23 20 23H53C55.2 23 57 24.8 57 27V44H18C16.9 44 16 43.1 16 42Z"
                            fill="#0F172A"
                          />
                          <path
                            d="M57 29H68.5C70.2 29 71.8 29.9 72.7 31.4L77.2 38.6C77.7 39.4 78 40.3 78 41.3V44H57V29Z"
                            fill="#1E293B"
                          />
                          <path
                            d="M60 32H67.5L71.2 37.5H60V32Z"
                            fill="#CBD5E1"
                          />
                          <rect x="44" y="19.5" width="9" height="3.5" rx="1.75" fill="#E11920" />
                          <path
                            d="M35.5 29V38M31 33.5H40"
                            stroke="#E11920"
                            strokeWidth="2.8"
                            strokeLinecap="round"
                          />
                          <circle cx="29" cy="45.5" r="5.2" fill="#334155" stroke="#FFFFFF" strokeWidth="1.8" />
                          <circle cx="66" cy="45.5" r="5.2" fill="#334155" stroke="#FFFFFF" strokeWidth="1.8" />
                        </svg>
                      </div>

                      <div className="text-right">
                        <span className="inline-flex items-center rounded-full border border-slate-200/90 bg-slate-100/90 px-3 py-1 text-[12px] font-bold tracking-wide tabular-nums text-[#334155]">
                          {vehiclePlate}
                        </span>
                        <p className="mt-1.5 text-[11.5px] font-semibold uppercase tracking-[0.07em] text-[#64748B]">
                          Standby · Shift Paused
                        </p>
                      </div>
                    </div>

                    <h1 className="mt-5 font-[family-name:var(--font-display)] text-[24px] sm:text-[26px] font-bold tracking-tight text-[#0F172A]">
                      Ready to start shift, {driverName.split(' ')[0]}?
                    </h1>
                    <p className="mt-2 text-[14.5px] leading-relaxed text-[#475569]">
                      You are currently offline. Go online to receive nearby emergency and scheduled ambulance requests.
                    </p>

                    <div className="mt-5 grid grid-cols-2 gap-2.5">
                      <div className="rounded-2xl border border-slate-200/80 bg-slate-100/75 px-4 py-3 shadow-[inset_0_1px_2px_rgba(15,23,42,0.05)]">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                          Today’s Trips
                        </p>
                        <p className="mt-0.5 text-[18px] font-extrabold tabular-nums text-[#0F172A]">
                          {todayStats.count}
                        </p>
                      </div>
                      <div className="rounded-2xl border border-emerald-200/75 bg-emerald-50/75 px-4 py-3 shadow-[inset_0_1px_2px_rgba(5,150,105,0.06)]">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#047857]">
                          Today’s Earnings
                        </p>
                        <p className="mt-0.5 text-[18px] font-extrabold tabular-nums text-[#059669]">
                          {todayStats.earningsLabel}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsOnline(true)}
                      className="mt-6 flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-2xl px-5 text-[16px] font-bold text-white transition-all duration-150 hover:brightness-110 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A] focus-visible:ring-offset-2"
                      style={{
                        background: 'linear-gradient(180deg, #0B0F17 0%, #161F30 100%)',
                        boxShadow:
                          'inset 0 1px 0 rgba(255,255,255,0.18), 0 12px 26px -6px rgba(15,23,42,0.32)',
                      }}
                    >
                      <Power className="h-5 w-5 text-[#22C55E]" aria-hidden="true" />
                      <span>Go Online to Receive Requests</span>
                    </button>
                  </div>
                </section>
              ) : (
                /* Online & Browsing — Prominent 3D Globe Dispatch Radar + Floating Compact Frosted Card */
                <div className="mx-auto flex w-full max-w-4xl flex-col gap-3.5 lg:grid lg:grid-cols-12 lg:items-start">
                  <div className="lg:col-span-7">
                    <DriverGlobeMap
                      unitCode={unitCode}
                      unitLocation={DRIVER_UNIT_COORDS}
                      requests={globeMarkers}
                      selectedRequestId={incomingRequest?.id ?? null}
                      onSelectRequest={(id) => setSelectedRequestId(id)}
                      isOnline={isOnline}
                    />
                  </div>

                  <div className="lg:col-span-5">
                    {incomingRequest ? (
                      <section
                        aria-label="Incoming dispatch request"
                        className="w-full rounded-[28px] p-[4px]"
                        style={{
                          background:
                            'linear-gradient(155deg, rgba(225,25,32,0.34) 0%, rgba(255,255,255,0.82) 28%, rgba(148,163,184,0.28) 68%, rgba(255,255,255,0.72) 100%)',
                          border: '1px solid rgba(255,255,255,0.78)',
                          boxShadow:
                            '0 -6px 24px -10px rgba(225,25,32,0.24), 0 20px 42px -14px rgba(15,23,42,0.22), inset 0 1px 0 rgba(255,255,255,0.88)',
                        }}
                      >
                        <div className="relative overflow-hidden rounded-[24px] bg-white/90 backdrop-blur-xl">
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 top-0 h-16"
                            style={{
                              background:
                                'radial-gradient(85% 100% at 50% 0%, rgba(225,25,32,0.11) 0%, transparent 100%)',
                            }}
                          />

                          {/* Smooth 15-second top freshness countdown bar */}
                          <div
                            aria-hidden="true"
                            className="relative h-1.5 w-full overflow-hidden bg-slate-200/75"
                          >
                            <div
                              key={incomingRequest.id}
                              className="resq-driver-countdown-bar h-full w-full"
                              style={{
                                background:
                                  'linear-gradient(90deg, #B91C1C 0%, #E11920 65%, #EF4444 100%)',
                              }}
                            />
                          </div>

                          <div className="relative z-10 p-4 sm:p-5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11.5px] font-bold ${
                                    TIER_BADGE_META[incomingRequest.tier].badgeClass
                                  }`}
                                >
                                  {TIER_BADGE_META[incomingRequest.tier].short}
                                </span>
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-red-200/80 bg-red-50/90 px-2.5 py-0.5 text-[11.5px] font-bold text-[#B91C1C]">
                                  <span
                                    aria-hidden="true"
                                    className="h-1.5 w-1.5 rounded-full bg-[#E11920]"
                                  />
                                  <span>
                                    {incomingRequest.isSimulated
                                      ? 'Nearby Request'
                                      : 'Live Patient'}
                                  </span>
                                </span>
                              </div>

                              <span className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[#64748B] tabular-nums">
                                {availableRequests.length > 1
                                  ? `${availableRequests.findIndex((r) => r.id === incomingRequest.id) + 1}/${availableRequests.length} active`
                                  : `Unit ${unitCode}`}
                              </span>
                            </div>

                            {/* Compact Recessed Metric Tiles: DISTANCE · ETA · FARE */}
                            <div className="mt-3 grid grid-cols-3 gap-2">
                              <div className="rounded-xl border border-slate-200/80 bg-slate-100/75 px-2.5 py-2 text-center shadow-[inset_0_1px_2px_rgba(15,23,42,0.05)]">
                                <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#64748B]">
                                  Distance
                                </p>
                                <p className="mt-0.5 text-[16px] font-extrabold tabular-nums text-[#0F172A]">
                                  {incomingRequest.distanceKm} km
                                </p>
                              </div>

                              <div className="rounded-xl border border-red-200/70 bg-red-50/75 px-2.5 py-2 text-center shadow-[inset_0_1px_2px_rgba(225,25,32,0.06)]">
                                <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#991B1B]">
                                  ETA
                                </p>
                                <p className="mt-0.5 text-[16px] font-extrabold tabular-nums text-[#E11920]">
                                  {incomingRequest.etaMinutes} min
                                </p>
                              </div>

                              <div className="rounded-xl border border-emerald-200/75 bg-emerald-50/75 px-2.5 py-2 text-center shadow-[inset_0_1px_2px_rgba(5,150,105,0.06)]">
                                <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#065F46]">
                                  Fare
                                </p>
                                <p className="mt-0.5 text-[16px] font-extrabold tabular-nums text-[#059669]">
                                  {incomingRequest.fareLabel}
                                </p>
                              </div>
                            </div>

                            {/* Compact Pickup & Drop-off Vertical Mini-Route Connector */}
                            <div className="mt-3.5 flex items-stretch gap-3">
                              <div className="flex flex-col items-center py-1" aria-hidden="true">
                                <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#E11920] ring-4 ring-red-500/15" />
                                <span className="my-1 w-px flex-1 border-l-2 border-dotted border-slate-300" />
                                <span className="h-2.5 w-2.5 shrink-0 rounded-[3px] bg-[#0F172A] ring-4 ring-slate-900/10" />
                              </div>

                              <div className="min-w-0 flex-1 space-y-2">
                                <div>
                                  <p className="text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#64748B]">
                                    Pickup Location
                                  </p>
                                  <h2 className="mt-0.5 line-clamp-2 text-[16px] font-bold leading-snug text-[#0F172A]">
                                    {incomingRequest.pickupLabel}
                                  </h2>
                                </div>

                                <div>
                                  <p className="text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#64748B]">
                                    Drop-off Hospital
                                  </p>
                                  <p className="mt-0.5 truncate text-[13.5px] font-semibold text-[#334155]">
                                    {incomingRequest.hospitalName}
                                  </p>
                                </div>
                              </div>
                            </div>

                            {/* Compact Patient Row + Emerald Circular Call Button (48x48) */}
                            <div className="mt-3.5 flex items-center justify-between gap-2.5 rounded-2xl border border-slate-200/80 bg-slate-100/70 px-3.5 py-2.5 shadow-[inset_0_1px_2px_rgba(15,23,42,0.04)]">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200/90 bg-white text-[#0F172A] shadow-xs">
                                  <UserCheck className="h-4.5 w-4.5" aria-hidden="true" />
                                </div>
                                <div className="min-w-0">
                                  <p className="truncate text-[14.5px] font-bold text-[#0F172A]">
                                    {incomingRequest.patientName}
                                  </p>
                                  {incomingRequest.bloodGroup &&
                                  incomingRequest.bloodGroup !== 'Unknown' ? (
                                    <span className="mt-0.5 inline-flex items-center rounded-full border border-red-200/85 bg-red-50 px-2 py-0.5 text-[10.5px] font-bold text-[#B91C1C]">
                                      Blood {incomingRequest.bloodGroup}
                                    </span>
                                  ) : (
                                    <span className="text-[12px] font-medium text-[#475569]">
                                      Ready for pickup
                                    </span>
                                  )}
                                </div>
                              </div>

                              <a
                                href={sanitizeTelHref(incomingRequest.patientPhone)}
                                aria-label={`Call ${incomingRequest.patientName}`}
                                className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white transition-transform duration-150 hover:brightness-105 active:scale-[0.95]"
                                style={{
                                  background:
                                    'linear-gradient(180deg, #10B981 0%, #059669 55%, #047857 100%)',
                                  boxShadow:
                                    'inset 0 1px 0 rgba(255,255,255,0.34), 0 8px 18px -4px rgba(5,150,105,0.48)',
                                }}
                              >
                                <PhoneCall className="h-5 w-5" aria-hidden="true" />
                              </a>
                            </div>

                            {/* Tactile Primary Accept + Frosted Skip Pill Underneath */}
                            <div className="mt-4 flex flex-col gap-2">
                              <button
                                type="button"
                                onClick={() => handleAcceptDispatch(incomingRequest)}
                                className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl px-5 text-[15.5px] font-extrabold uppercase tracking-[0.06em] text-white transition-all duration-150 hover:brightness-110 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A] focus-visible:ring-offset-2"
                                style={{
                                  background: 'linear-gradient(180deg, #0B0F17 0%, #161F30 100%)',
                                  boxShadow:
                                    'inset 0 1px 0 rgba(255,255,255,0.18), 0 12px 26px -8px rgba(225,25,32,0.38), 0 6px 16px -4px rgba(15,23,42,0.32)',
                                }}
                              >
                                <span>ACCEPT DISPATCH</span>
                                <ArrowRight className="h-5 w-5 text-[#E11920]" aria-hidden="true" />
                              </button>

                              <button
                                type="button"
                                onClick={() => handleSkipDispatch(incomingRequest)}
                                className="flex min-h-[44px] w-full items-center justify-center rounded-2xl border border-slate-200/80 bg-white/70 px-5 text-[14px] font-semibold text-[#475569] backdrop-blur-sm transition-colors hover:bg-white hover:text-[#0F172A] active:scale-[0.98] cursor-pointer"
                              >
                                Skip
                              </button>
                            </div>
                          </div>
                        </div>
                      </section>
                    ) : (
                      /* Online — Waiting for Requests (Compact Frosted Card beside/below 3D Globe) */
                      <section
                        aria-label="Listening for dispatch requests"
                        className="w-full rounded-[28px] p-[4px]"
                        style={{
                          background:
                            'linear-gradient(145deg, rgba(255,255,255,0.78) 0%, rgba(148,163,184,0.26) 52%, rgba(255,255,255,0.62) 100%)',
                          border: '1px solid rgba(255,255,255,0.75)',
                          boxShadow:
                            '0 16px 38px -14px rgba(15,23,42,0.18), inset 0 1px 0 rgba(255,255,255,0.85)',
                        }}
                      >
                        <div className="rounded-[24px] bg-white/88 p-6 text-center backdrop-blur-xl">
                          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-200/80 bg-emerald-50/90 text-[#059669] shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
                            <Radio className="h-6 w-6" aria-hidden="true" />
                          </div>
                          <h2 className="mt-3.5 font-[family-name:var(--font-display)] text-[19px] font-bold text-[#0F172A]">
                            Listening for nearby dispatches
                          </h2>
                          <p className="mt-1.5 text-[13.5px] text-[#475569]">
                            Unit {unitCode} is online on the 3D radar. New patient requests will pin here automatically.
                          </p>
                          <button
                            type="button"
                            onClick={() => setStandbyQueue(createStandbyQueue())}
                            className="mt-4 inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-slate-200/90 bg-white/75 px-5 text-[14px] font-semibold text-[#0F172A] backdrop-blur-sm transition-colors hover:bg-white active:scale-[0.98] cursor-pointer"
                          >
                            <span>Refresh Nearby Queue</span>
                          </button>
                        </div>
                      </section>
                    )}
                  </div>
                </div>
              )}
            </>
          ) : (
            /* Tab 2: Today's Trips + Earnings + Switch / Sign Out */
            <div className="mx-auto w-full max-w-3xl space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div
                  className="rounded-[24px] p-[3px]"
                  style={{
                    background:
                      'linear-gradient(145deg, rgba(255,255,255,0.78) 0%, rgba(148,163,184,0.24) 100%)',
                    border: '1px solid rgba(255,255,255,0.72)',
                    boxShadow: '0 12px 28px -12px rgba(15,23,42,0.16)',
                  }}
                >
                  <div className="rounded-[21px] bg-white/90 p-5 backdrop-blur-xl">
                    <p className="text-[11.5px] font-bold uppercase tracking-[0.07em] text-[#64748B]">
                      Today’s Trips
                    </p>
                    <p className="mt-1 font-[family-name:var(--font-display)] text-[30px] font-extrabold tabular-nums text-[#0F172A]">
                      {todayStats.count}
                    </p>
                  </div>
                </div>

                <div
                  className="rounded-[24px] p-[3px]"
                  style={{
                    background:
                      'linear-gradient(145deg, rgba(255,255,255,0.78) 0%, rgba(16,185,129,0.2) 100%)',
                    border: '1px solid rgba(255,255,255,0.72)',
                    boxShadow: '0 12px 28px -12px rgba(15,23,42,0.16)',
                  }}
                >
                  <div className="rounded-[21px] bg-white/90 p-5 backdrop-blur-xl">
                    <p className="text-[11.5px] font-bold uppercase tracking-[0.07em] text-[#64748B]">
                      Today’s Earnings
                    </p>
                    <p className="mt-1 font-[family-name:var(--font-display)] text-[30px] font-extrabold tabular-nums text-[#059669]">
                      {todayStats.earningsLabel}
                    </p>
                  </div>
                </div>
              </div>

              <section
                aria-label="Completed trips history"
                className="rounded-[26px] p-[3px]"
                style={{
                  background:
                    'linear-gradient(145deg, rgba(255,255,255,0.78) 0%, rgba(148,163,184,0.24) 100%)',
                  border: '1px solid rgba(255,255,255,0.72)',
                  boxShadow: '0 12px 28px -12px rgba(15,23,42,0.14)',
                }}
              >
                <div className="rounded-[23px] bg-white/90 p-5 backdrop-blur-xl">
                  <h2 className="text-[15px] font-bold text-[#0F172A]">
                    Recent completed trips
                  </h2>
                  {completedTrips.length === 0 ? (
                    <p className="mt-3 text-[13.5px] text-[#64748B]">
                      No trips completed yet today. Go online on the Requests tab to accept a dispatch.
                    </p>
                  ) : (
                    <ul className="mt-3 divide-y divide-slate-200/70">
                      {completedTrips.slice(0, 8).map((trip) => (
                        <li
                          key={trip.id}
                          className="flex items-center justify-between gap-3 py-3.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-[14.5px] font-semibold text-[#0F172A]">
                              {trip.pickupLabel}
                            </p>
                            <p className="truncate text-[12.5px] text-[#64748B]">
                              {trip.hospitalName} · {TIER_BADGE_META[trip.tier].short} ·{' '}
                              {formatClockTime(trip.completedAtMs)}
                            </p>
                          </div>
                          <span className="shrink-0 text-[15px] font-bold tabular-nums text-[#059669]">
                            {trip.fareLabel}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>

              {/* Easy Testing Role Switch & Sign Out */}
              <section
                aria-label="Account and portal mode"
                className="rounded-[26px] p-[3px]"
                style={{
                  background:
                    'linear-gradient(145deg, rgba(255,255,255,0.78) 0%, rgba(148,163,184,0.24) 100%)',
                  border: '1px solid rgba(255,255,255,0.72)',
                  boxShadow: '0 12px 28px -12px rgba(15,23,42,0.14)',
                }}
              >
                <div className="space-y-3 rounded-[23px] bg-white/90 p-5 backdrop-blur-xl">
                  <div>
                    <p className="text-[14.5px] font-bold text-[#0F172A]">{driverName}</p>
                    <p className="text-[12.5px] text-[#64748B]">
                      {user.email} · Unit {unitCode}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={onSwitchToUserMode}
                      className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl px-4 text-[14.5px] font-bold text-white transition-all duration-150 hover:brightness-110 active:scale-[0.98] cursor-pointer"
                      style={{
                        background: 'linear-gradient(180deg, #0B0F17 0%, #161F30 100%)',
                        boxShadow:
                          'inset 0 1px 0 rgba(255,255,255,0.18), 0 8px 18px -5px rgba(15,23,42,0.28)',
                      }}
                    >
                      <ShieldCheck className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                      <span>Switch to User mode</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleSignOut}
                      disabled={signingOut}
                      className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-slate-200/90 bg-white/75 px-4 text-[14.5px] font-bold text-[#0F172A] backdrop-blur-sm transition-colors hover:bg-white active:scale-[0.98] disabled:opacity-60 cursor-pointer"
                    >
                      <LogOut className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                      <span>{signingOut ? 'Signing out…' : 'Sign Out'}</span>
                    </button>
                  </div>
                </div>
              </section>
            </div>
          )}
        </div>

        {/* Frosted Glassmorphism 2-Tab Bottom Dock */}
        <div
          style={{
            backgroundColor: 'rgba(221, 228, 238, 0.68)',
            backdropFilter: 'blur(16px) saturate(160%)',
            WebkitBackdropFilter: 'blur(16px) saturate(160%)',
            borderTop: '1px solid rgba(255, 255, 255, 0.72)',
            boxShadow:
              'inset 0 1px 0 rgba(255, 255, 255, 0.52), 0 -10px 30px -12px rgba(15, 23, 42, 0.16)',
          }}
          className="sticky bottom-0 z-30 mt-auto shrink-0 rounded-t-[26px] px-4 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          <nav
            aria-label="Driver navigation"
            className="mx-auto grid max-w-md grid-cols-2 gap-2 rounded-[20px] border border-white/65 bg-white/40 p-1.5 backdrop-blur-md shadow-[inset_0_1px_1px_rgba(255,255,255,0.65)]"
          >
            <button
              type="button"
              onClick={() => setActiveTab('requests')}
              aria-current={activeTab === 'requests' ? 'page' : undefined}
              style={
                activeTab === 'requests'
                  ? {
                      background: 'linear-gradient(180deg, #0B0F17 0%, #161F30 100%)',
                      boxShadow:
                        'inset 0 1px 0 rgba(255,255,255,0.2), 0 8px 18px -5px rgba(15,23,42,0.34)',
                    }
                  : undefined
              }
              className={`relative flex min-h-[48px] items-center justify-center gap-2 rounded-[15px] px-4 text-[14.5px] font-bold transition-all duration-150 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A] ${
                activeTab === 'requests'
                  ? 'text-white'
                  : 'text-[#334155] hover:bg-white/60'
              }`}
            >
              <Truck className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
              <span>Requests</span>
              {(incomingRequest || activeTrip) && activeTab !== 'requests' && (
                <span
                  aria-label="Active request available"
                  className="h-2.5 w-2.5 rounded-full bg-[#E11920] shadow-[0_0_6px_rgba(225,25,32,0.55)]"
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('trips')}
              aria-current={activeTab === 'trips' ? 'page' : undefined}
              style={
                activeTab === 'trips'
                  ? {
                      background: 'linear-gradient(180deg, #0B0F17 0%, #161F30 100%)',
                      boxShadow:
                        'inset 0 1px 0 rgba(255,255,255,0.2), 0 8px 18px -5px rgba(15,23,42,0.34)',
                    }
                  : undefined
              }
              className={`flex min-h-[48px] items-center justify-center gap-2 rounded-[15px] px-4 text-[14.5px] font-bold transition-all duration-150 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A] ${
                activeTab === 'trips'
                  ? 'text-white'
                  : 'text-[#334155] hover:bg-white/60'
              }`}
            >
              <ClipboardList className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
              <span>Trips</span>
            </button>
          </nav>
        </div>
      </main>
    </div>
  );
};
