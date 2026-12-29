import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { signOut, type User } from 'firebase/auth';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  LogOut,
  MapPin,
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
import type { AmbulanceTierId } from '../types/dispatch';
import { BrandHeader } from './BrandHeader';

interface DriverDashboardScreenProps {
  user: User;
  profile: UserPrivateProfile | null;
  onSwitchToUserMode: () => void;
}

type DriverTab = 'requests' | 'trips';

const TIER_BADGE_META: Record<
  AmbulanceTierId,
  { short: string; label: string; badgeClass: string }
> = {
  bls: {
    short: 'BLS',
    label: 'Basic Support',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200/90',
  },
  als: {
    short: 'Cardiac ALS',
    label: 'Cardiac ALS',
    badgeClass: 'bg-red-50 text-[#B91C1C] border-red-200/90',
  },
  icu: {
    short: 'ICU',
    label: 'Critical ICU',
    badgeClass: 'bg-slate-900 text-white border-slate-800',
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

function createSampleStandbyRequest(): SharedDriverDispatch {
  return {
    id: `dsp_standby_${Date.now().toString(36)}`,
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
    createdAtMs: Date.now(),
    isSimulated: true,
  };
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
  const [standbyRequest, setStandbyRequest] = useState<SharedDriverDispatch | null>(
    null
  );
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
    if (
      standbyRequest &&
      standbyRequest.driverAccepted &&
      standbyRequest.driverStage !== 'completed'
    ) {
      return standbyRequest;
    }
    return null;
  }, [sharedDispatches, standbyRequest]);

  // Derive next incoming request waiting for driver acceptance (real user requests first)
  const incomingRequest = useMemo(() => {
    if (!isOnline || activeTrip) return null;
    const livePending = sharedDispatches.find(
      (d) =>
        !d.driverAccepted &&
        !d.driverSkipped &&
        d.status !== 'completed' &&
        d.status !== 'cancelled'
    );
    if (livePending) return livePending;
    if (
      standbyRequest &&
      !standbyRequest.driverAccepted &&
      !standbyRequest.driverSkipped
    ) {
      return standbyRequest;
    }
    return null;
  }, [activeTrip, isOnline, sharedDispatches, standbyRequest]);

  // When Online with no real user request queued yet, gently surface a realistic dispatch card
  useEffect(() => {
    if (!isOnline || activeTrip) return;
    const hasPendingLive = sharedDispatches.some(
      (d) =>
        !d.driverAccepted &&
        !d.driverSkipped &&
        d.status !== 'completed' &&
        d.status !== 'cancelled'
    );
    if (hasPendingLive || standbyRequest) return;

    const timer = window.setTimeout(() => {
      setStandbyRequest(createSampleStandbyRequest());
    }, 650);

    return () => window.clearTimeout(timer);
  }, [activeTrip, isOnline, sharedDispatches, standbyRequest]);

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
        setStandbyRequest(null);
      }
      return next;
    });
  };

  const handleAcceptDispatch = (req: SharedDriverDispatch) => {
    if (req.isSimulated) {
      setStandbyRequest({
        ...req,
        status: 'assigned',
        driverAccepted: true,
        driverStage: 'accepted',
      });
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
      setStandbyRequest({
        ...req,
        driverSkipped: true,
      });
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
        setStandbyRequest(null);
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
      setStandbyRequest({
        ...trip,
        status: mappedFirestoreStatus,
        driverStage: nextStage,
      });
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
      {/* Architectural Daylight City Street-Grid Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden [mask-image:linear-gradient(to_bottom,rgba(0,0,0,0.85)_0%,rgba(0,0,0,0.45)_42%,transparent_72%)] [-webkit-mask-image:linear-gradient(to_bottom,rgba(0,0,0,0.85)_0%,rgba(0,0,0,0.45)_42%,transparent_72%)]"
      >
        <svg className="h-full w-full" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern
              id="resq-driver-street-grid"
              width="96"
              height="96"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M32 0V96M64 0V96M0 32H96M0 64H96"
                fill="none"
                stroke="rgba(15, 23, 42, 0.045)"
                strokeWidth="0.75"
              />
              <path
                d="M96 0H0V96"
                fill="none"
                stroke="rgba(15, 23, 42, 0.07)"
                strokeWidth="1"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#resq-driver-street-grid)" />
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
        {/* Frosted Sticky Driver Header */}
        <header
          style={{
            backgroundColor: isHeaderScrolled
              ? 'rgba(221, 228, 238, 0.48)'
              : 'rgba(215, 224, 235, 0.14)',
            backdropFilter: isHeaderScrolled
              ? 'blur(12px) saturate(145%)'
              : 'blur(4px)',
            WebkitBackdropFilter: isHeaderScrolled
              ? 'blur(12px) saturate(145%)'
              : 'blur(4px)',
            borderBottom: isHeaderScrolled
              ? '1px solid rgba(255, 255, 255, 0.48)'
              : '1px solid transparent',
            boxShadow: isHeaderScrolled
              ? '0 1px 0 rgba(15, 23, 42, 0.06), 0 8px 24px -10px rgba(15, 23, 42, 0.12)'
              : 'none',
          }}
          className="sticky top-0 z-30 w-full shrink-0 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2.5 lg:pt-[max(1.1rem,env(safe-area-inset-top))] transition-[background-color,border-color,box-shadow,backdrop-filter] duration-200"
        >
          <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2.5 px-4 sm:px-6">
            <div className="flex items-center gap-2.5 min-w-0">
              <BrandHeader variant="light" size="prominent" />
              <span className="rounded-full border border-slate-300/75 bg-white/80 px-2.5 py-0.5 text-[11.5px] font-bold tracking-wide tabular-nums text-[#0F172A] shadow-xs whitespace-nowrap">
                {unitCode}
              </span>
            </div>

            <button
              type="button"
              onClick={handleToggleOnline}
              aria-pressed={isOnline}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full px-4 text-[13px] font-bold tracking-wide whitespace-nowrap transition-all duration-150 active:scale-[0.97] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#DDE4EE] ${
                isOnline
                  ? 'bg-[#059669] text-white shadow-[0_6px_18px_-4px_rgba(5,150,105,0.5)] hover:bg-[#047857] focus-visible:ring-[#059669]'
                  : 'border border-slate-300/90 bg-white/90 text-[#334155] shadow-sm hover:bg-white focus-visible:ring-slate-900'
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-2.5 w-2.5 rounded-full ${
                  isOnline ? 'bg-white' : 'bg-slate-400'
                }`}
              />
              <span>{isOnline ? 'Online' : 'Offline'}</span>
            </button>
          </div>
        </header>

        {/* Main Content Body */}
        <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 px-4 pt-3 pb-6 sm:px-6">
          {tripToast && (
            <div
              role="status"
              className="resq-fade-up flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/95 px-4 py-3 text-[13.5px] font-semibold text-emerald-900 shadow-sm"
            >
              <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-[#059669]" aria-hidden="true" />
              <span>{tripToast}</span>
            </div>
          )}

          {activeTab === 'requests' ? (
            <>
              {/* Active Trip State */}
              {activeTrip && activeStepMeta ? (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
                  {/* Left Column (Desktop) / Top (Mobile): Live Map Preview */}
                  <section
                    aria-label="Live trip route preview"
                    className="lg:col-span-6 rounded-[26px] border border-white/60 bg-white/80 p-2 shadow-[0_14px_34px_-12px_rgba(15,23,42,0.18)] backdrop-blur-md"
                  >
                    <div className="relative overflow-hidden rounded-[20px] bg-[#080A0E] p-4 text-white">
                      <svg
                        viewBox="0 0 360 150"
                        preserveAspectRatio="xMidYMid slice"
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 h-full w-full opacity-90"
                      >
                        <rect width="360" height="150" fill="#07090E" />
                        <g stroke="#171E2B" strokeWidth="1.2">
                          <path d="M0 34H360M0 78H360M0 118H360" />
                          <path d="M62 0V150M148 0V150M234 0V150M312 0V150" />
                        </g>
                        {/* Route glow & path */}
                        <path
                          d="M 52 108 Q 145 96 196 64 T 308 42"
                          fill="none"
                          stroke="#38BDF8"
                          strokeWidth="7"
                          strokeOpacity="0.24"
                          strokeLinecap="round"
                        />
                        <path
                          d="M 52 108 Q 145 96 196 64 T 308 42"
                          fill="none"
                          stroke="#38BDF8"
                          strokeWidth="3.2"
                          strokeLinecap="round"
                        />
                        {/* Unit Pin moving across step progress */}
                        {(() => {
                          const markerCoords = [
                            { x: 64, y: 106 },
                            { x: 162, y: 80 },
                            { x: 224, y: 54 },
                            { x: 284, y: 45 },
                          ][activeStepMeta.index] ?? { x: 64, y: 106 };
                          return (
                            <g transform={`translate(${markerCoords.x}, ${markerCoords.y})`}>
                              <circle r="13" fill="rgba(225,25,32,0.28)" />
                              <circle
                                r="7"
                                fill="#E11920"
                                stroke="#FFFFFF"
                                strokeWidth="2.2"
                              />
                            </g>
                          );
                        })()}
                        {/* Destination Pin */}
                        <g transform="translate(308, 42)">
                          <circle r="10" fill="rgba(56,189,248,0.25)" />
                          <circle
                            r="5"
                            fill="#38BDF8"
                            stroke="#FFFFFF"
                            strokeWidth="2"
                          />
                        </g>
                      </svg>

                      <div className="relative z-10 flex min-h-[144px] flex-col justify-between">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-black/70 border border-white/15 px-3 py-1 text-[12px] font-semibold text-sky-300 backdrop-blur-sm">
                            <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {activeTrip.distanceKm} km · {activeTrip.etaMinutes} min
                            </span>
                          </span>
                          <span className="rounded-full bg-black/70 border border-white/15 px-3 py-1 text-[12px] font-bold tabular-nums text-white backdrop-blur-sm">
                            {activeTrip.fareLabel}
                          </span>
                        </div>

                        <div className="mt-10 flex items-end justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-300">
                              {activeStepMeta.index < 3 ? 'Pickup target' : 'Hospital drop-off'}
                            </p>
                            <p className="truncate text-[15px] font-bold text-white">
                              {activeStepMeta.index < 3
                                ? activeTrip.pickupLabel
                                : activeTrip.hospitalName}
                            </p>
                          </div>

                          <a
                            href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
                              activeStepMeta.index < 3
                                ? `${activeTrip.pickupLat},${activeTrip.pickupLng}`
                                : activeTrip.hospitalName
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-white px-3.5 text-[12.5px] font-bold text-[#0F172A] shadow-md transition-transform active:scale-[0.97] whitespace-nowrap"
                          >
                            <span>Open Maps</span>
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        </div>
                      </div>
                    </div>
                  </section>

                  {/* Right Column (Desktop) / Bottom (Mobile): Active Trip Controls */}
                  <section
                    aria-label="Active trip progress"
                    className="lg:col-span-6 rounded-[26px] border border-white/85 bg-white p-5 shadow-[0_14px_34px_-12px_rgba(15,23,42,0.14)]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11.5px] font-bold ${
                          TIER_BADGE_META[activeTrip.tier].badgeClass
                        }`}
                      >
                        {TIER_BADGE_META[activeTrip.tier].short}
                      </span>
                      <span className="text-[12.5px] font-semibold tabular-nums text-[#475569]">
                        Step {activeStepMeta.index + 1} of 4
                      </span>
                    </div>

                    {/* 4-Step Progress Bar */}
                    <div
                      aria-hidden="true"
                      className="mt-3 grid grid-cols-4 gap-1.5"
                    >
                      {TRIP_STEPS.map((stepItem, idx) => (
                        <div
                          key={stepItem.stage}
                          className={`h-2 rounded-full transition-colors ${
                            idx <= activeStepMeta.index
                              ? 'bg-[#E11920]'
                              : 'bg-slate-200'
                          }`}
                        />
                      ))}
                    </div>

                    <h2 className="mt-4 font-[family-name:var(--font-display)] text-[19px] font-bold tracking-tight text-[#0F172A]">
                      {activeStepMeta.step.statusTitle}
                    </h2>

                    <div className="mt-4 space-y-3 rounded-2xl border border-slate-200/80 bg-slate-50/85 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                            Patient
                          </p>
                          <p className="truncate text-[16px] font-bold text-[#0F172A]">
                            {activeTrip.patientName}
                            {activeTrip.bloodGroup && activeTrip.bloodGroup !== 'Unknown'
                              ? ` · ${activeTrip.bloodGroup}`
                              : ''}
                          </p>
                        </div>

                        <a
                          href={sanitizeTelHref(activeTrip.patientPhone)}
                          aria-label={`Call ${activeTrip.patientName}`}
                          className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#059669] text-white shadow-[0_6px_16px_-4px_rgba(5,150,105,0.45)] transition-transform hover:bg-[#047857] active:scale-[0.96]"
                        >
                          <PhoneCall className="h-5 w-5" aria-hidden="true" />
                        </a>
                      </div>

                      <div className="border-t border-slate-200/80 pt-3 space-y-2 text-[13.5px]">
                        <div className="flex items-start gap-2">
                          <MapPin
                            className="mt-0.5 h-4 w-4 shrink-0 text-[#E11920]"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <span className="font-semibold text-[#475569]">Pickup: </span>
                            <span className="font-semibold text-[#0F172A]">
                              {activeTrip.pickupLabel}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-start gap-2">
                          <ShieldCheck
                            className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <span className="font-semibold text-[#475569]">Hospital: </span>
                            <span className="font-semibold text-[#0F172A]">
                              {activeTrip.hospitalName}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Single Big Trip Progression CTA */}
                    <button
                      type="button"
                      onClick={() => handleAdvanceTripStage(activeTrip)}
                      className="mt-4 flex min-h-[56px] w-full items-center justify-between rounded-2xl px-5 text-[16px] font-bold text-white transition-all duration-150 hover:brightness-110 active:scale-[0.985] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A] focus-visible:ring-offset-2"
                      style={{
                        background:
                          activeStepMeta.index === 3
                            ? 'linear-gradient(180deg, #059669 0%, #047857 100%)'
                            : 'linear-gradient(180deg, #0B0F17 0%, #161F30 100%)',
                        boxShadow:
                          'inset 0 1px 0 rgba(255,255,255,0.2), 0 10px 24px -6px rgba(15,23,42,0.28)',
                      }}
                    >
                      <span>{activeStepMeta.step.actionLabel}</span>
                      <ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true" />
                    </button>
                  </section>
                </div>
              ) : !isOnline ? (
                /* Offline State */
                <section
                  aria-label="Driver offline status"
                  className="mx-auto w-full max-w-2xl rounded-[28px] border border-white/85 bg-white p-6 sm:p-8 shadow-[0_16px_38px_-14px_rgba(15,23,42,0.16)]"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-[#334155]">
                      <Truck className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <span className="text-[13px] font-semibold tabular-nums text-[#475569]">
                      {vehiclePlate}
                    </span>
                  </div>

                  <h1 className="mt-5 font-[family-name:var(--font-display)] text-[24px] sm:text-[26px] font-bold tracking-tight text-[#0F172A]">
                    Ready to start shift, {driverName.split(' ')[0]}?
                  </h1>
                  <p className="mt-2 text-[14.5px] leading-relaxed text-[#475569]">
                    You are currently offline. Go online to receive nearby emergency and scheduled ambulance requests.
                  </p>

                  <div className="mt-5 flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-slate-50 px-4 py-3 text-[13.5px] font-semibold tabular-nums text-[#334155]">
                    <span>Today: {todayStats.count} trips</span>
                    <span aria-hidden="true">·</span>
                    <span>{todayStats.earningsLabel} earned</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsOnline(true)}
                    className="mt-6 flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-2xl px-5 text-[16px] font-bold text-white transition-all duration-150 hover:brightness-110 active:scale-[0.985] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A] focus-visible:ring-offset-2"
                    style={{
                      background: 'linear-gradient(180deg, #0B0F17 0%, #161F30 100%)',
                      boxShadow:
                        'inset 0 1px 0 rgba(255,255,255,0.18), 0 10px 24px -6px rgba(15,23,42,0.28)',
                    }}
                  >
                    <Power className="h-5 w-5 text-[#22C55E]" aria-hidden="true" />
                    <span>Go Online to Receive Requests</span>
                  </button>
                </section>
              ) : incomingRequest ? (
                /* Online — Incoming Dispatch Request Card */
                <section
                  aria-label="Incoming dispatch request"
                  className="mx-auto w-full max-w-2xl rounded-[28px] border border-red-200/80 bg-white p-5 sm:p-7 shadow-[0_18px_42px_-12px_rgba(225,25,32,0.2),0_4px_14px_rgba(15,23,42,0.08)]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded-full border px-3 py-1 text-[12px] font-bold ${
                          TIER_BADGE_META[incomingRequest.tier].badgeClass
                        }`}
                      >
                        {TIER_BADGE_META[incomingRequest.tier].short}
                      </span>
                      <span className="text-[12.5px] font-semibold text-[#E11920]">
                        {incomingRequest.isSimulated ? 'Nearby Request' : 'Live Patient Request'}
                      </span>
                    </div>

                    <span className="text-[19px] font-extrabold tabular-nums text-[#0F172A]">
                      {incomingRequest.fareLabel}
                    </span>
                  </div>

                  {/* Distance & ETA Big Daylight Strip */}
                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-slate-200/80 bg-slate-50 px-3.5 py-3 text-center">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                        Distance
                      </p>
                      <p className="mt-0.5 text-[17px] font-extrabold tabular-nums text-[#0F172A]">
                        {incomingRequest.distanceKm} km
                      </p>
                    </div>
                    <div className="border-x border-slate-200/90">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                        ETA
                      </p>
                      <p className="mt-0.5 text-[17px] font-extrabold tabular-nums text-[#E11920]">
                        {incomingRequest.etaMinutes} min
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                        Fare
                      </p>
                      <p className="mt-0.5 text-[17px] font-extrabold tabular-nums text-[#059669]">
                        {incomingRequest.fareLabel}
                      </p>
                    </div>
                  </div>

                  {/* Pickup & Hospital Info */}
                  <div className="mt-4 space-y-3">
                    <div>
                      <p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                        Pickup Location
                      </p>
                      <h2 className="mt-0.5 text-[18px] sm:text-[20px] font-bold leading-snug text-[#0F172A]">
                        {incomingRequest.pickupLabel}
                      </h2>
                      <p className="mt-1 text-[13.5px] font-medium text-[#475569]">
                        Drop-off: {incomingRequest.hospitalName}
                      </p>
                    </div>

                    {/* Patient + Call Quick Button */}
                    <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/90 px-4 py-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white border border-slate-200 text-[#0F172A]">
                          <UserCheck className="h-5 w-5" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-[15px] font-bold text-[#0F172A]">
                            {incomingRequest.patientName}
                          </p>
                          <p className="truncate text-[12.5px] font-medium text-[#475569]">
                            {incomingRequest.bloodGroup &&
                            incomingRequest.bloodGroup !== 'Unknown'
                              ? `Blood ${incomingRequest.bloodGroup}`
                              : 'Patient ready for pickup'}
                          </p>
                        </div>
                      </div>

                      <a
                        href={sanitizeTelHref(incomingRequest.patientPhone)}
                        aria-label={`Call ${incomingRequest.patientName}`}
                        className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#059669] text-white shadow-[0_6px_16px_-4px_rgba(5,150,105,0.45)] transition-transform hover:bg-[#047857] active:scale-[0.96]"
                      >
                        <PhoneCall className="h-5 w-5" aria-hidden="true" />
                      </a>
                    </div>
                  </div>

                  {/* Primary Accept + Subtle Skip */}
                  <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
                    <button
                      type="button"
                      onClick={() => handleAcceptDispatch(incomingRequest)}
                      className="flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-2xl px-5 text-[16px] font-extrabold tracking-[0.03em] text-white transition-all duration-150 hover:brightness-110 active:scale-[0.985] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A] focus-visible:ring-offset-2"
                      style={{
                        background: 'linear-gradient(180deg, #0B0F17 0%, #161F30 100%)',
                        boxShadow:
                          'inset 0 1px 0 rgba(255,255,255,0.18), 0 10px 24px -6px rgba(15,23,42,0.28)',
                      }}
                    >
                      <span>ACCEPT DISPATCH</span>
                      <ArrowRight className="h-5 w-5 text-[#E11920]" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSkipDispatch(incomingRequest)}
                      className="flex min-h-[52px] sm:min-w-[112px] items-center justify-center rounded-2xl border border-slate-300/90 bg-slate-100/80 px-5 text-[14.5px] font-semibold text-[#475569] transition-colors hover:bg-slate-200/80 hover:text-[#0F172A] active:scale-[0.98] cursor-pointer"
                    >
                      Skip
                    </button>
                  </div>
                </section>
              ) : (
                /* Online — Waiting for Requests (after skip or while scanning) */
                <section
                  aria-label="Listening for dispatch requests"
                  className="mx-auto w-full max-w-2xl rounded-[28px] border border-white/85 bg-white p-6 sm:p-8 text-center shadow-[0_14px_34px_-12px_rgba(15,23,42,0.14)]"
                >
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#059669]">
                    <Radio className="h-7 w-7" aria-hidden="true" />
                  </div>
                  <h2 className="mt-4 font-[family-name:var(--font-display)] text-[21px] font-bold text-[#0F172A]">
                    Listening for nearby dispatches
                  </h2>
                  <p className="mt-1.5 text-[14px] text-[#475569]">
                    Unit {unitCode} is online. New requests from patients or the dispatch grid will appear here right away.
                  </p>
                  <button
                    type="button"
                    onClick={() => setStandbyRequest(createSampleStandbyRequest())}
                    className="mt-5 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-slate-50 px-5 text-[14px] font-semibold text-[#0F172A] transition-colors hover:bg-slate-100 active:scale-[0.98] cursor-pointer"
                  >
                    <span>Refresh Nearby Queue</span>
                  </button>
                </section>
              )}
            </>
          ) : (
            /* Tab 2: Today's Trips + Earnings + Switch / Sign Out */
            <div className="mx-auto w-full max-w-3xl space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-[24px] border border-white/85 bg-white p-5 shadow-[0_12px_28px_-12px_rgba(15,23,42,0.14)]">
                  <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                    Today’s Trips
                  </p>
                  <p className="mt-1 font-[family-name:var(--font-display)] text-[30px] font-extrabold tabular-nums text-[#0F172A]">
                    {todayStats.count}
                  </p>
                </div>

                <div className="rounded-[24px] border border-white/85 bg-white p-5 shadow-[0_12px_28px_-12px_rgba(15,23,42,0.14)]">
                  <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                    Today’s Earnings
                  </p>
                  <p className="mt-1 font-[family-name:var(--font-display)] text-[30px] font-extrabold tabular-nums text-[#059669]">
                    {todayStats.earningsLabel}
                  </p>
                </div>
              </div>

              <section
                aria-label="Completed trips history"
                className="rounded-[26px] border border-white/85 bg-white p-5 shadow-[0_12px_28px_-12px_rgba(15,23,42,0.12)]"
              >
                <h2 className="text-[15px] font-bold text-[#0F172A]">
                  Recent completed trips
                </h2>
                {completedTrips.length === 0 ? (
                  <p className="mt-3 text-[13.5px] text-[#64748B]">
                    No trips completed yet today. Go online on the Requests tab to accept a dispatch.
                  </p>
                ) : (
                  <ul className="mt-3 divide-y divide-slate-100">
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
              </section>

              {/* Easy Testing Role Switch & Sign Out */}
              <section
                aria-label="Account and portal mode"
                className="rounded-[26px] border border-white/85 bg-white p-5 shadow-[0_12px_28px_-12px_rgba(15,23,42,0.12)] space-y-3"
              >
                <div>
                  <p className="text-[14.5px] font-bold text-[#0F172A]">{driverName}</p>
                  <p className="text-[12.5px] text-[#64748B]">
                    {user.email} · Unit {unitCode}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 pt-1">
                  <button
                    type="button"
                    onClick={onSwitchToUserMode}
                    className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl px-4 text-[14.5px] font-bold text-white transition-all duration-150 hover:brightness-110 active:scale-[0.985] cursor-pointer"
                    style={{
                      background: 'linear-gradient(180deg, #0B0F17 0%, #161F30 100%)',
                      boxShadow:
                        'inset 0 1px 0 rgba(255,255,255,0.18), 0 6px 16px -4px rgba(15,23,42,0.22)',
                    }}
                  >
                    <ShieldCheck className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                    <span>Switch to User mode</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSignOut}
                    disabled={signingOut}
                    className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-slate-100 px-4 text-[14.5px] font-bold text-[#0F172A] transition-colors hover:bg-slate-200 active:scale-[0.985] disabled:opacity-60 cursor-pointer"
                  >
                    <LogOut className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                    <span>{signingOut ? 'Signing out…' : 'Sign Out'}</span>
                  </button>
                </div>
              </section>
            </div>
          )}
        </div>

        {/* Frosted Glassmorphism 2-Tab Bottom Dock */}
        <div
          style={{
            backgroundColor: 'rgba(221, 228, 238, 0.72)',
            backdropFilter: 'blur(14px) saturate(150%)',
            WebkitBackdropFilter: 'blur(14px) saturate(150%)',
            borderTop: '1px solid rgba(255, 255, 255, 0.68)',
            boxShadow:
              '0 -1px 0 rgba(15, 23, 42, 0.05), 0 -10px 28px -12px rgba(15, 23, 42, 0.14)',
          }}
          className="sticky bottom-0 z-30 mt-auto shrink-0 rounded-t-[26px] px-4 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          <nav
            aria-label="Driver navigation"
            className="mx-auto grid max-w-md grid-cols-2 gap-2"
          >
            <button
              type="button"
              onClick={() => setActiveTab('requests')}
              aria-current={activeTab === 'requests' ? 'page' : undefined}
              className={`relative flex min-h-[52px] items-center justify-center gap-2 rounded-2xl px-4 text-[14.5px] font-bold transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A] ${
                activeTab === 'requests'
                  ? 'bg-[#0F172A] text-white shadow-[0_6px_16px_-4px_rgba(15,23,42,0.3)]'
                  : 'text-[#334155] hover:bg-white/60'
              }`}
            >
              <Truck className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
              <span>Requests</span>
              {(incomingRequest || activeTrip) && activeTab !== 'requests' && (
                <span
                  aria-label="Active request available"
                  className="h-2.5 w-2.5 rounded-full bg-[#E11920]"
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('trips')}
              aria-current={activeTab === 'trips' ? 'page' : undefined}
              className={`flex min-h-[52px] items-center justify-center gap-2 rounded-2xl px-4 text-[14.5px] font-bold transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A] ${
                activeTab === 'trips'
                  ? 'bg-[#0F172A] text-white shadow-[0_6px_16px_-4px_rgba(15,23,42,0.3)]'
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
