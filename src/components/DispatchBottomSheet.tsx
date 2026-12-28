import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  PhoneCall,
  RefreshCw,
} from 'lucide-react';
import { TIER_CATALOG } from '../services/dispatchService';
import type { UserPrivateProfile } from '../services/userProfileService';
import type {
  AmbulanceTier,
  AmbulanceTierId,
  DispatchStage,
  HospitalResult,
  RouteTelemetry,
} from '../types/dispatch';
import { AmbulanceVehicleIcon } from './AmbulanceVehicleIcon';

export const AMBULANCE_TIERS: AmbulanceTier[] = [
  TIER_CATALOG.bls,
  TIER_CATALOG.als,
  TIER_CATALOG.icu,
];

interface DispatchBottomSheetProps {
  pickupLabel: string;
  pickupWarning?: string | null;
  gpsError?: string | null;
  dispatchError?: string | null;
  onOpenPickupSearch: () => void;
  hospitals: HospitalResult[];
  hospitalsLoading: boolean;
  hospitalsError: string | null;
  onRetryHospitals: () => void;
  selectedHospital: HospitalResult | null;
  onSelectHospital: (hospital: HospitalResult) => void;
  selectedTier: AmbulanceTierId;
  onSelectTier: (tier: AmbulanceTierId) => void;
  routeTelemetry: RouteTelemetry | null;
  routeError: string | null;
  dispatchStage: DispatchStage;
  isSubmittingDispatch?: boolean;
  assignedUnitCode?: string;
  assignedVehiclePlate?: string;
  onRequestDispatch: () => void;
  onConfirmArrival?: () => void;
  onCompleteHandoff?: () => void;
  onStartNewRequest?: () => void;
  onBackToHome?: () => void;
  onCancelDispatch: () => void;
  profile: UserPrivateProfile | null;
  onOpenProfile: () => void;
  unitEtaSeconds: number;
  dispatchPin: string;
  collapsed: boolean;
  onToggleCollapse: (next?: boolean) => void;
}

export const DispatchBottomSheet: React.FC<DispatchBottomSheetProps> = ({
  pickupLabel,
  pickupWarning,
  gpsError,
  dispatchError,
  onOpenPickupSearch,
  hospitals,
  hospitalsLoading,
  hospitalsError,
  onRetryHospitals,
  selectedHospital,
  onSelectHospital,
  selectedTier,
  onSelectTier,
  routeTelemetry,
  routeError,
  dispatchStage,
  isSubmittingDispatch = false,
  assignedUnitCode,
  assignedVehiclePlate,
  onRequestDispatch,
  onConfirmArrival,
  onCompleteHandoff,
  onStartNewRequest,
  onBackToHome,
  onCancelDispatch,
  profile,
  onOpenProfile,
  unitEtaSeconds,
  dispatchPin,
  collapsed,
  onToggleCollapse,
}) => {
  const [hospitalListOpen, setHospitalListOpen] = useState(false);
  const [dragMaxHeight, setDragMaxHeight] = useState<number | null>(null);
  const sheetRef = useRef<HTMLElement | null>(null);
  const dragStartYRef = useRef<number | null>(null);
  const dragStartHeightRef = useRef<number>(0);
  const rawDeltaYRef = useRef(0);
  const movedDuringDragRef = useRef(false);

  const activeTierObj =
    AMBULANCE_TIERS.find((t) => t.id === selectedTier) ?? AMBULANCE_TIERS[1];

  const displayUnitCode = assignedUnitCode || activeTierObj.code;
  const displayPlate = assignedVehiclePlate || activeTierObj.vehiclePlate;
  const destinationName = selectedHospital?.name ?? 'Nearest Emergency Center';

  const hospitalEtaMins = routeTelemetry?.durationMillis
    ? Math.max(1, Math.round(routeTelemetry.durationMillis / 60000))
    : null;
  const hospitalDistKm = routeTelemetry?.distanceMeters
    ? (routeTelemetry.distanceMeters / 1000).toFixed(1)
    : null;

  const etaMinDisplay = Math.max(1, Math.ceil(unitEtaSeconds / 60));
  const initialEtaTotal = activeTierObj.etaMinutes * 60;
  const progressPct =
    dispatchStage === 'arrived' || dispatchStage === 'completed'
      ? 100
      : dispatchStage === 'assigned'
        ? 15
        : Math.min(
            96,
            Math.max(
              18,
              Math.round(((initialEtaTotal - unitEtaSeconds) / initialEtaTotal) * 100)
            )
          );

  const isEnRouteOrAssigned =
    dispatchStage === 'assigned' || dispatchStage === 'en_route';
  const isActiveEmergency =
    dispatchStage === 'searching' ||
    isEnRouteOrAssigned ||
    dispatchStage === 'arrived';

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStartYRef.current = e.clientY;
    dragStartHeightRef.current = sheetRef.current?.offsetHeight ?? 420;
    rawDeltaYRef.current = 0;
    movedDuringDragRef.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    const dy = e.clientY - dragStartYRef.current;
    rawDeltaYRef.current = dy;
    if (Math.abs(dy) > 6) {
      movedDuringDragRef.current = true;
    }

    // Never apply negative/out-of-bounds translateY that lifts or clips bottom-0.
    // Instead, compress height monotonically during downward drag and snap open on upward drag.
    if (!collapsed && dy > 0) {
      const clampedHeight = Math.max(
        112,
        dragStartHeightRef.current - Math.min(dragStartHeightRef.current - 112, dy)
      );
      setDragMaxHeight(clampedHeight);
    } else if (collapsed && dy < -24) {
      dragStartYRef.current = null;
      rawDeltaYRef.current = 0;
      setDragMaxHeight(null);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      onToggleCollapse(false);
    } else {
      setDragMaxHeight(null);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const dy = rawDeltaYRef.current;
    if (!movedDuringDragRef.current) {
      onToggleCollapse(!collapsed);
    } else if (!collapsed && dy > 44) {
      onToggleCollapse(true);
    } else if (collapsed && dy < -18) {
      onToggleCollapse(false);
    }

    dragStartYRef.current = null;
    rawDeltaYRef.current = 0;
    setDragMaxHeight(null);
  };

  return (
    <section
      ref={sheetRef}
      aria-label={
        isActiveEmergency ? 'Live Dispatch Status' : 'Request RESQ Ambulance'
      }
      style={{
        maxHeight: dragMaxHeight !== null ? `${dragMaxHeight}px` : undefined,
      }}
      className={`flex w-full flex-col max-h-[85dvh] lg:max-h-[calc(100dvh-100px)] overflow-hidden rounded-t-[24px] lg:rounded-2xl border-t border-slate-200/80 lg:border lg:border-slate-200/80 bg-white text-[#0F172A] shadow-[0_-10px_30px_rgba(15,23,42,0.22)] px-5 pt-1 pb-[calc(1rem+env(safe-area-inset-bottom))] lg:pt-2.5 lg:pb-4 ${
        dragMaxHeight === null
          ? 'transition-[max-height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]'
          : ''
      }`}
    >
      {/* Interactive Drag & Tap Sheet Handle */}
      <div
        role="button"
        tabIndex={0}
        aria-expanded={!collapsed}
        aria-label={
          collapsed ? 'Expand ambulance panel' : 'Slide down to expand map'
        }
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggleCollapse(!collapsed);
          }
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="flex min-h-[44px] shrink-0 flex-col items-center justify-center py-2 touch-none cursor-grab active:cursor-grabbing select-none rounded-t-[20px]"
      >
        <div className="h-1 w-10 rounded-full bg-[#CBD5E1]" />
        <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B] hover:text-[#334155] transition-colors">
          {collapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5 text-[#047857]" aria-hidden="true" />
              <span>Show dispatch options</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Slide down for full map</span>
            </>
          )}
        </span>
      </div>

      {collapsed ? (
        /* Collapsed Mini Summary Bar */
        <div className="resq-fade-in shrink-0 flex items-center justify-between gap-3 pt-1 pb-1">
          <button
            type="button"
            onClick={() => onToggleCollapse(false)}
            className="min-w-0 min-h-[44px] flex-1 text-left cursor-pointer"
          >
            {isEnRouteOrAssigned ? (
              <>
                <p className="truncate text-[14.5px] font-semibold tabular-nums text-[#0F172A]">
                  {dispatchStage === 'assigned'
                    ? `Unit assigned · PIN ${dispatchPin}`
                    : `Arriving in ${etaMinDisplay} min · PIN ${dispatchPin}`}
                </p>
                <p className="truncate text-[12px] text-[#475569]">
                  {displayUnitCode} → {destinationName}
                </p>
              </>
            ) : dispatchStage === 'arrived' ? (
              <>
                <p className="truncate text-[14.5px] font-semibold tabular-nums text-[#047857]">
                  Ambulance arrived · PIN {dispatchPin}
                </p>
                <p className="truncate text-[12px] text-[#475569]">
                  {displayUnitCode} ({displayPlate}) at {pickupLabel}
                </p>
              </>
            ) : dispatchStage === 'completed' ? (
              <>
                <p className="truncate text-[14.5px] font-semibold text-[#0F172A]">
                  Handoff completed
                </p>
                <p className="truncate text-[12px] text-[#475569]">
                  {destinationName}
                </p>
              </>
            ) : (
              <>
                <p className="truncate text-[14.5px] font-semibold text-[#0F172A]">
                  {pickupLabel} → {destinationName}
                </p>
                <p className="truncate text-[12px] tabular-nums text-[#475569]">
                  {activeTierObj.name} · {activeTierObj.rateLabel}
                  {hospitalEtaMins !== null ? ` · ${hospitalEtaMins} min` : ''}
                </p>
              </>
            )}
          </button>

          {isEnRouteOrAssigned || dispatchStage === 'arrived' ? (
            <a
              href="tel:112"
              className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 text-[13px] font-semibold tabular-nums text-[#B91C1C] transition-colors hover:bg-[#FEE2E2] active:scale-[0.98]"
            >
              <PhoneCall className="h-3.5 w-3.5 shrink-0 text-[#E11920]" aria-hidden="true" />
              <span>Call 112</span>
            </a>
          ) : dispatchStage === 'completed' ? (
            <button
              type="button"
              onClick={onStartNewRequest}
              className="h-11 shrink-0 whitespace-nowrap rounded-xl bg-[#0F172A] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#1E293B] active:scale-[0.98] cursor-pointer"
            >
              New Request
            </button>
          ) : (
            <button
              type="button"
              onClick={onRequestDispatch}
              disabled={dispatchStage === 'searching' || isSubmittingDispatch}
              className="h-11 shrink-0 whitespace-nowrap rounded-xl bg-[#0F172A] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#1E293B] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              {dispatchStage === 'searching' ? 'Dispatching…' : 'Request'}
            </button>
          )}
        </div>
      ) : (
        /* Expanded Sheet Layout: Scrollable Middle + Pinned Footer */
        <div className="resq-fade-in flex min-h-0 flex-1 flex-col overflow-hidden">
          {dispatchError && (
            <div
              role="alert"
              className="mb-2.5 shrink-0 flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-[12.5px] text-[#991B1B]"
            >
              <AlertTriangle
                className="h-4 w-4 shrink-0 mt-0.5 text-[#E11920]"
                aria-hidden="true"
              />
              <span>{dispatchError}</span>
            </div>
          )}

          {isEnRouteOrAssigned ? (
            <>
              <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3.5 pt-1 pr-0.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="inline-block text-[11px] font-semibold uppercase tracking-wider text-[#047857]">
                      {dispatchStage === 'assigned'
                        ? 'Unit Assigned'
                        : 'En Route To Pickup'}
                    </span>
                    <h2 className="text-[20px] font-semibold tracking-tight text-[#0F172A] tabular-nums">
                      {dispatchStage === 'assigned'
                        ? `${displayUnitCode} assigned`
                        : `Arriving in ${etaMinDisplay} min`}
                    </h2>
                    <p className="mt-0.5 truncate text-[13px] text-[#475569]">
                      {activeTierObj.name} · {activeTierObj.crewSummary}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1.5 text-right shrink-0">
                    <span className="block text-[10px] font-medium text-[#047857]">PIN</span>
                    <span className="text-[14px] font-bold tracking-wider text-[#047857] tabular-nums">
                      {dispatchPin}
                    </span>
                  </div>
                </div>

                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                  <div
                    className="h-full rounded-full bg-[#059669] transition-[width] duration-700 ease-linear"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>

                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <AmbulanceVehicleIcon tier={selectedTier} active variant="light" />
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-[#0F172A]">
                        {displayPlate}
                      </p>
                      <p className="truncate text-[12.5px] tabular-nums text-[#475569]">
                        {displayUnitCode} · {pickupLabel}
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-[#E2E8F0] pt-1 flex items-center justify-between gap-2 text-[12.5px]">
                    <span className="truncate tabular-nums text-[#475569]">
                      To <strong className="font-semibold text-[#0F172A]">{destinationName}</strong>
                      {hospitalEtaMins !== null ? ` · ${hospitalEtaMins} min` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={onOpenProfile}
                      className="inline-flex min-h-[44px] items-center font-semibold text-[#047857] hover:underline shrink-0 cursor-pointer"
                    >
                      {profile?.bloodGroup && profile.bloodGroup !== 'Unknown'
                        ? `ID · ${profile.bloodGroup}`
                        : 'Medical ID'}
                    </button>
                  </div>
                </div>
              </div>

              <div className="shrink-0 pt-3 space-y-1">
                <div className="flex gap-2.5">
                  <a
                    href="tel:112"
                    className="inline-flex h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-[13.5px] font-semibold tabular-nums text-[#B91C1C] transition-colors hover:bg-[#FEE2E2] active:scale-[0.985]"
                  >
                    <PhoneCall className="h-4 w-4 shrink-0 text-[#E11920]" aria-hidden="true" />
                    <span>Call 112</span>
                  </a>
                  {onConfirmArrival && (
                    <button
                      type="button"
                      onClick={onConfirmArrival}
                      className="h-11 flex-1 whitespace-nowrap rounded-xl bg-[#0F172A] text-[13.5px] font-semibold text-white transition-colors hover:bg-[#1E293B] active:scale-[0.985] cursor-pointer"
                    >
                      Mark arrived
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={onCancelDispatch}
                  className="flex min-h-[44px] w-full items-center justify-center text-center text-[13px] font-medium text-[#B91C1C] hover:text-[#991B1B] transition-colors cursor-pointer"
                >
                  Cancel dispatch
                </button>
              </div>
            </>
          ) : dispatchStage === 'arrived' ? (
            <>
              <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3.5 pt-1 pr-0.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#047857]">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
                      <span>On Scene</span>
                    </span>
                    <h2 className="text-[20px] font-semibold tracking-tight text-[#0F172A]">
                      Ambulance arrived
                    </h2>
                    <p className="mt-0.5 truncate text-[13px] tabular-nums text-[#475569]">
                      Share PIN {dispatchPin} with paramedics · {displayUnitCode}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1.5 text-right shrink-0">
                    <span className="block text-[10px] font-medium text-[#047857]">PIN</span>
                    <span className="text-[14px] font-bold tracking-wider text-[#047857] tabular-nums">
                      {dispatchPin}
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <AmbulanceVehicleIcon tier={selectedTier} active variant="light" />
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-[#0F172A]">
                        {displayPlate}
                      </p>
                      <p className="truncate text-[12.5px] text-[#475569]">
                        Pickup: {pickupLabel}
                      </p>
                    </div>
                  </div>
                  <div className="border-t border-[#E2E8F0] pt-1 flex items-center justify-between gap-2 text-[12.5px]">
                    <span className="truncate text-[#475569]">
                      Hospital: <strong className="font-semibold text-[#0F172A]">{destinationName}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={onOpenProfile}
                      className="inline-flex min-h-[44px] items-center font-semibold text-[#047857] hover:underline shrink-0 cursor-pointer"
                    >
                      Medical ID
                    </button>
                  </div>
                </div>
              </div>

              <div className="shrink-0 pt-3 flex gap-2.5">
                <a
                  href="tel:112"
                  className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-[13.5px] font-semibold tabular-nums text-[#B91C1C] transition-colors hover:bg-[#FEE2E2] active:scale-[0.985]"
                >
                  <PhoneCall className="h-4 w-4 shrink-0 text-[#E11920]" aria-hidden="true" />
                  <span>Call 112</span>
                </a>
                {onCompleteHandoff && (
                  <button
                    type="button"
                    onClick={onCompleteHandoff}
                    className="h-11 flex-1 rounded-xl bg-[#0F172A] text-[13.5px] font-semibold text-white transition-colors hover:bg-[#1E293B] active:scale-[0.985] cursor-pointer"
                  >
                    Complete handoff
                  </button>
                )}
              </div>
            </>
          ) : dispatchStage === 'completed' ? (
            <>
              <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3.5 pt-1 pr-0.5">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[#A7F3D0] bg-[#ECFDF5] text-[#059669] shrink-0">
                    <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-[18px] font-semibold tracking-tight text-[#0F172A]">
                      Hospital handoff complete
                    </h2>
                    <p className="mt-0.5 truncate text-[13px] tabular-nums text-[#475569]">
                      {displayUnitCode} ({displayPlate}) · {destinationName}
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-[12.5px] tabular-nums text-[#334155] space-y-1">
                  <p className="truncate">
                    <span className="text-[#64748B]">Pickup:</span> {pickupLabel}
                  </p>
                  <p className="truncate">
                    <span className="text-[#64748B]">Hospital:</span> {destinationName}
                  </p>
                  <p>
                    <span className="text-[#64748B]">Dispatch PIN:</span> #{dispatchPin}
                  </p>
                </div>
              </div>

              <div className="shrink-0 pt-3 flex gap-2.5">
                {onBackToHome && (
                  <button
                    type="button"
                    onClick={onBackToHome}
                    className="h-11 flex-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[13.5px] font-semibold text-[#0F172A] transition-colors hover:bg-slate-100 active:scale-[0.985] cursor-pointer"
                  >
                    Return Home
                  </button>
                )}
                {onStartNewRequest && (
                  <button
                    type="button"
                    onClick={onStartNewRequest}
                    className="h-11 flex-1 rounded-xl bg-[#0F172A] text-[13.5px] font-semibold text-white transition-colors hover:bg-[#1E293B] active:scale-[0.985] cursor-pointer"
                  >
                    New Request
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              {/* Scrollable Middle: Route Card + Hospital Picker + Ambulance Tiers */}
              <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 pt-1 pr-0.5">
                {(gpsError || pickupWarning) && (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] text-amber-900"
                  >
                    <AlertTriangle
                      className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-600"
                      aria-hidden="true"
                    />
                    <span>{gpsError || pickupWarning}</span>
                  </div>
                )}

                {/* Unified Pickup -> Hospital Route Card */}
                <div className="relative rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] overflow-hidden">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute left-[18.5px] top-[28px] h-[36px] w-px bg-[#CBD5E1]"
                  />
                  <button
                    type="button"
                    onClick={onOpenPickupSearch}
                    className="flex min-h-[48px] w-full items-center gap-3 px-3.5 py-2 text-left hover:bg-slate-100/80 transition-colors cursor-pointer"
                  >
                    <span className="relative z-10 h-2.5 w-2.5 rounded-full bg-[#0F172A] shrink-0" />
                    <div className="min-w-0 flex-1">
                      <span className="block text-[11px] text-[#64748B]">Pickup</span>
                      <span className="block truncate text-[13.5px] font-medium text-[#0F172A]">
                        {pickupLabel}
                      </span>
                    </div>
                    <ChevronRight
                      className="h-4 w-4 text-[#64748B] shrink-0"
                      aria-hidden="true"
                    />
                  </button>

                  <div className="border-t border-[#E2E8F0] ml-9" />

                  <button
                    type="button"
                    onClick={() => setHospitalListOpen((prev) => !prev)}
                    aria-expanded={hospitalListOpen}
                    className="flex min-h-[48px] w-full items-center gap-3 px-3.5 py-2 text-left hover:bg-slate-100/80 transition-colors cursor-pointer"
                  >
                    <span className="relative z-10 h-2.5 w-2.5 rounded-sm bg-[#E11920] shrink-0" />
                    <div className="min-w-0 flex-1">
                      <span className="block text-[11px] text-[#64748B]">
                        {hospitalEtaMins !== null && hospitalDistKm !== null
                          ? `Hospital · ${hospitalEtaMins} min (${hospitalDistKm} km)`
                          : hospitalsLoading
                            ? 'Finding nearest hospital…'
                            : 'Destination hospital'}
                      </span>
                      <span className="block truncate text-[13.5px] font-medium text-[#0F172A]">
                        {selectedHospital
                          ? selectedHospital.name
                          : hospitalsLoading
                            ? 'Locating emergency centers…'
                            : 'Nearest Emergency Center'}
                      </span>
                    </div>
                    <ChevronDown
                      className={`h-4 w-4 text-[#64748B] transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] shrink-0 ${
                        hospitalListOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  <div
                    className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                      hospitalListOpen
                        ? 'grid-rows-[1fr] opacity-100'
                        : 'grid-rows-[0fr] opacity-0'
                    }`}
                  >
                    <div className="overflow-hidden">
                      <div className="border-t border-[#E2E8F0] bg-white max-h-[164px] overflow-y-auto divide-y divide-[#E2E8F0]">
                        {hospitalsError ? (
                          <div className="flex items-center justify-between gap-2 px-4 py-1.5 text-[12.5px] text-[#B91C1C]">
                            <span className="min-w-0">{hospitalsError}</span>
                            <button
                              type="button"
                              onClick={onRetryHospitals}
                              className="inline-flex min-h-[44px] shrink-0 items-center gap-1 px-2 font-semibold text-[#0F172A] cursor-pointer"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                              <span>Retry</span>
                            </button>
                          </div>
                        ) : hospitals.length === 0 ? (
                          <p className="px-4 py-3 text-[12.5px] text-[#475569]">
                            {hospitalsLoading
                              ? 'Loading nearby hospitals…'
                              : 'Using nearest emergency hospital automatically.'}
                          </p>
                        ) : (
                          hospitals.map((hosp) => {
                            const active = selectedHospital?.id === hosp.id;
                            const km = (hosp.straightLineMeters / 1000).toFixed(1);
                            return (
                              <button
                                key={hosp.id}
                                type="button"
                                onClick={() => {
                                  onSelectHospital(hosp);
                                  setHospitalListOpen(false);
                                }}
                                className="flex min-h-[48px] w-full items-center justify-between gap-3 px-4 py-2 text-left transition-colors hover:bg-[#F8FAFC] active:bg-slate-100 cursor-pointer"
                              >
                                <div className="min-w-0">
                                  <p className="truncate text-[13px] font-medium text-[#0F172A]">
                                    {hosp.name}
                                  </p>
                                  <p className="truncate text-[11.5px] tabular-nums text-[#64748B]">
                                    {km} km away · {hosp.address}
                                  </p>
                                </div>
                                {active && (
                                  <Check
                                    className="h-4 w-4 text-[#047857] shrink-0"
                                    aria-hidden="true"
                                  />
                                )}
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {routeError && (
                  <p className="text-[12px] text-amber-700 px-1">{routeError}</p>
                )}

                {/* Ambulance Tier List */}
                <div
                  className="space-y-1.5 pb-1"
                  role="radiogroup"
                  aria-label="Ambulance support level"
                >
                  {AMBULANCE_TIERS.map((tier) => {
                    const active = selectedTier === tier.id;
                    return (
                      <button
                        key={tier.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => onSelectTier(tier.id)}
                        className={`relative flex min-h-[58px] w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.985] cursor-pointer overflow-hidden ${
                          active
                            ? 'border border-[#059669]/45 bg-[#ECFDF5]/60 shadow-[0_0_0_1px_rgba(5,150,105,0.12)]'
                            : 'border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-slate-100/70 hover:border-slate-300'
                        }`}
                      >
                        {active && (
                          <span
                            aria-hidden="true"
                            className="absolute left-0 top-2 bottom-2 w-[2px] rounded-full bg-[#059669]"
                          />
                        )}
                        <div className="flex items-center gap-3 min-w-0">
                          <AmbulanceVehicleIcon tier={tier.id} active={active} variant="light" />
                          <div className="min-w-0">
                            <div className="flex items-baseline gap-2">
                              <span className="text-[14px] font-semibold text-[#0F172A]">
                                {tier.name}
                              </span>
                              <span className="text-[11.5px] font-medium tabular-nums text-[#64748B]">
                                {tier.etaMinutes} min
                              </span>
                            </div>
                            <p className="truncate text-[12px] text-[#475569]">
                              {tier.subtitle}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <span className="text-[14px] font-semibold text-[#0F172A] tabular-nums">
                            {tier.rateLabel}
                          </span>
                          <span
                            aria-hidden="true"
                            className={`h-2 w-2 rounded-full transition-colors ${
                              active ? 'bg-[#059669]' : 'bg-[#CBD5E1]'
                            }`}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Pinned Footer: Medical ID & Emergency 112 + Primary Request CTA */}
              <div className="shrink-0 space-y-1.5 border-t border-[#E2E8F0] pt-1.5 mt-1">
                <div className="flex items-center justify-between gap-2 px-1 text-[12.5px]">
                  <button
                    type="button"
                    onClick={onOpenProfile}
                    className="inline-flex min-h-[44px] min-w-0 items-center truncate text-[#475569] hover:text-[#0F172A] transition-colors cursor-pointer"
                  >
                    <span className="truncate">
                      Medical ID:{' '}
                      <span className="font-semibold text-[#047857]">
                        {profile?.bloodGroup && profile.bloodGroup !== 'Unknown'
                          ? profile.bloodGroup
                          : profile?.fullName || 'Add details'}
                      </span>
                    </span>
                  </button>

                  <a
                    href="tel:112"
                    className="inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap font-semibold tabular-nums text-[#B91C1C] hover:text-[#991B1B] transition-colors"
                  >
                    Emergency 112
                  </a>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={onRequestDispatch}
                    disabled={dispatchStage === 'searching' || isSubmittingDispatch}
                    className="h-[48px] flex-1 rounded-xl bg-[#0F172A] text-white text-[14.5px] font-semibold transition-colors hover:bg-[#1E293B] active:scale-[0.985] disabled:opacity-50 cursor-pointer"
                  >
                    {dispatchStage === 'searching' || isSubmittingDispatch
                      ? 'Assigning nearest ambulance…'
                      : `Request ${activeTierObj.name}`}
                  </button>
                  {dispatchStage === 'searching' && (
                    <button
                      type="button"
                      onClick={onCancelDispatch}
                      className="h-[48px] rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 text-[13.5px] font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
};
