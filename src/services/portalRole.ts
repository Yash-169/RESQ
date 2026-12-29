import type { AmbulanceTierId, DispatchRecord } from '../types/dispatch';
import type { ProfileMode } from './userProfileService';

export type PortalRole = 'user' | 'driver';

export type DriverTripStage =
  | 'accepted'
  | 'en_route'
  | 'arrived'
  | 'onboard'
  | 'completed';

export interface SharedDriverDispatch {
  id: string;
  uid: string;
  tier: AmbulanceTierId;
  unitCode: string;
  vehiclePlate: string;
  pickupLabel: string;
  pickupLat: number;
  pickupLng: number;
  hospitalName: string;
  hospitalAddress: string;
  patientName: string;
  patientPhone: string;
  bloodGroup: string;
  emergencyContact: string;
  distanceKm: number;
  etaMinutes: number;
  fareAmount: number;
  fareLabel: string;
  status: DispatchRecord['status'];
  driverAccepted: boolean;
  driverSkipped: boolean;
  driverStage?: DriverTripStage;
  createdAtMs: number;
  isSimulated?: boolean;
}

export interface CompletedDriverTrip {
  id: string;
  tier: AmbulanceTierId;
  unitCode: string;
  pickupLabel: string;
  hospitalName: string;
  patientName: string;
  distanceKm: number;
  fareAmount: number;
  fareLabel: string;
  completedAtMs: number;
}

const PORTAL_ROLE_KEY = 'resq_portal_role';
const SHARED_DISPATCHES_KEY = 'resq_shared_driver_dispatches';
const DRIVER_TRIPS_KEY = 'resq_driver_completed_trips';
const DRIVER_ONLINE_KEY = 'resq_driver_online';
const SHARED_DISPATCH_EVENT = 'resq-shared-dispatch-updated';

const TIER_FARE_MAP: Record<AmbulanceTierId, { amount: number; label: string; etaMin: number }> = {
  bls: { amount: 1200, label: '₹1,200', etaMin: 4 },
  als: { amount: 2400, label: '₹2,400', etaMin: 6 },
  icu: { amount: 4200, label: '₹4,200', etaMin: 9 },
};

function safeGetStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access errors in restricted frames
  }
  return null;
}

export function hasStoredPortalRole(): boolean {
  const storage = safeGetStorage();
  if (!storage) return false;
  const val = storage.getItem(PORTAL_ROLE_KEY);
  return val === 'user' || val === 'driver';
}

export function readStoredPortalRole(): PortalRole {
  const storage = safeGetStorage();
  if (!storage) return 'user';
  return storage.getItem(PORTAL_ROLE_KEY) === 'driver' ? 'driver' : 'user';
}

export function writeStoredPortalRole(role: PortalRole): void {
  const storage = safeGetStorage();
  if (!storage) return;
  try {
    storage.setItem(PORTAL_ROLE_KEY, role);
  } catch {
    // Ignore storage quota errors
  }
}

export function portalRoleToProfileMode(role: PortalRole): ProfileMode {
  return role === 'driver' ? 'responder' : 'patient';
}

export function profileModeToPortalRole(mode?: ProfileMode | null): PortalRole {
  return mode === 'responder' ? 'driver' : 'user';
}

export function getDriverOnlineState(): boolean {
  const storage = safeGetStorage();
  if (!storage) return false;
  return storage.getItem(DRIVER_ONLINE_KEY) === 'true';
}

export function setDriverOnlineState(online: boolean): void {
  const storage = safeGetStorage();
  if (!storage) return;
  try {
    storage.setItem(DRIVER_ONLINE_KEY, online ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

function notifySharedDispatchChange(): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(SHARED_DISPATCH_EVENT));
  } catch {
    // Ignore event dispatch errors
  }
}

export function getSharedDriverDispatches(): SharedDriverDispatch[] {
  const storage = safeGetStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(SHARED_DISPATCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SharedDriverDispatch =>
        Boolean(item && typeof item.id === 'string' && typeof item.pickupLabel === 'string')
    );
  } catch {
    return [];
  }
}

function writeSharedDriverDispatches(items: SharedDriverDispatch[]): void {
  const storage = safeGetStorage();
  if (!storage) return;
  try {
    storage.setItem(SHARED_DISPATCHES_KEY, JSON.stringify(items.slice(0, 20)));
    notifySharedDispatchChange();
  } catch {
    // Ignore storage quota errors
  }
}

export function publishUserDispatchForDriver(record: DispatchRecord): void {
  const fareMeta = TIER_FARE_MAP[record.tier] ?? TIER_FARE_MAP.als;
  const etaMinutes = Math.max(
    2,
    Math.round((record.etaSeconds || fareMeta.etaMin * 60) / 60)
  );
  const distanceKm = Number(Math.max(0.8, etaMinutes * 0.35).toFixed(1));

  const sharedEntry: SharedDriverDispatch = {
    id: record.id,
    uid: record.uid,
    tier: record.tier,
    unitCode: record.unitCode,
    vehiclePlate: record.vehiclePlate,
    pickupLabel: record.pickupLabel,
    pickupLat: record.pickupLat,
    pickupLng: record.pickupLng,
    hospitalName: record.hospitalName,
    hospitalAddress: record.hospitalAddress,
    patientName: record.patientName || 'RESQ Patient',
    patientPhone: record.patientPhone || '+91 9876543210',
    bloodGroup: record.bloodGroup || 'Unknown',
    emergencyContact: record.emergencyContact || '',
    distanceKm,
    etaMinutes,
    fareAmount: fareMeta.amount,
    fareLabel: fareMeta.label,
    status: record.status,
    driverAccepted: false,
    driverSkipped: false,
    createdAtMs: record.createdAtMs ?? Date.now(),
    isSimulated: false,
  };

  const existing = getSharedDriverDispatches().filter((d) => d.id !== sharedEntry.id);
  writeSharedDriverDispatches([sharedEntry, ...existing]);
}

export function syncUserDispatchLifecycleForDriver(
  dispatchId: string,
  patch: {
    status: DispatchRecord['status'];
    etaSeconds?: number;
  }
): void {
  const existing = getSharedDriverDispatches();
  const idx = existing.findIndex((item) => item.id === dispatchId);
  if (idx === -1) return;

  const target = existing[idx];
  const updated: SharedDriverDispatch = {
    ...target,
    status: patch.status,
    etaMinutes:
      typeof patch.etaSeconds === 'number' && patch.etaSeconds > 0
        ? Math.max(1, Math.round(patch.etaSeconds / 60))
        : target.etaMinutes,
  };
  const next = [...existing];
  next[idx] = updated;
  writeSharedDriverDispatches(next);
}

export function updateSharedDriverDispatch(
  dispatchId: string,
  updater: (prev: SharedDriverDispatch) => SharedDriverDispatch
): SharedDriverDispatch[] {
  const existing = getSharedDriverDispatches();
  const next = existing.map((item) => (item.id === dispatchId ? updater(item) : item));
  writeSharedDriverDispatches(next);
  return next;
}

export function subscribeSharedDriverDispatches(
  onChange: (items: SharedDriverDispatch[]) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handleUpdate = () => {
    onChange(getSharedDriverDispatches());
  };
  const handleStorage = (e: StorageEvent) => {
    if (!e.key || e.key === SHARED_DISPATCHES_KEY) {
      handleUpdate();
    }
  };
  window.addEventListener(SHARED_DISPATCH_EVENT, handleUpdate);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(SHARED_DISPATCH_EVENT, handleUpdate);
    window.removeEventListener('storage', handleStorage);
  };
}

export function getDriverCompletedTrips(): CompletedDriverTrip[] {
  const storage = safeGetStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(DRIVER_TRIPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CompletedDriverTrip =>
        Boolean(item && typeof item.id === 'string' && typeof item.fareAmount === 'number')
    );
  } catch {
    return [];
  }
}

export function recordDriverCompletedTrip(
  trip: CompletedDriverTrip
): CompletedDriverTrip[] {
  const existing = getDriverCompletedTrips().filter((t) => t.id !== trip.id);
  const next = [trip, ...existing].slice(0, 30);
  const storage = safeGetStorage();
  if (storage) {
    try {
      storage.setItem(DRIVER_TRIPS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}
