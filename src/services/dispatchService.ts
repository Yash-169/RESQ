import type { BloodGroup, UserPrivateProfile } from './userProfileService';
import type {
  AmbulanceTier,
  AmbulanceTierId,
  DispatchRecord,
  HospitalResult,
  PickupLocationMeta,
} from '../types/dispatch';
import { sanitizeText } from '../utils/validation';
import {
  publishUserDispatchForDriver,
  syncUserDispatchLifecycleForDriver,
} from './portalRole';

export const TIER_CATALOG: Record<AmbulanceTierId, AmbulanceTier> = {
  bls: {
    id: 'bls',
    code: 'BLS-01',
    name: 'Basic Support',
    subtitle: 'Oxygen, stretcher · EMT',
    etaMinutes: 4,
    rateLabel: '₹1,200',
    crewSummary: '1 EMT · First Aid & O2',
    vehiclePlate: 'MH 01 EM 1104',
  },
  als: {
    id: 'als',
    code: 'ALS-04',
    name: 'Cardiac ALS',
    subtitle: 'Monitor, AED · Paramedic',
    etaMinutes: 6,
    rateLabel: '₹2,400',
    crewSummary: 'Paramedic + ICU Rig',
    vehiclePlate: 'MH 01 EM 4092',
  },
  icu: {
    id: 'icu',
    code: 'MICU-09',
    name: 'Critical ICU',
    subtitle: 'Ventilator · Trauma Doctor',
    etaMinutes: 9,
    rateLabel: '₹4,200',
    crewSummary: 'Trauma MD + Ventilator',
    vehiclePlate: 'MH 01 EM 9007',
  },
};

export const ACTIVE_DISPATCH_STATUSES: ReadonlyArray<DispatchRecord['status']> = [
  'searching',
  'assigned',
  'en_route',
  'arrived',
];

export function isActiveDispatchStatus(status: DispatchRecord['status']): boolean {
  return ACTIVE_DISPATCH_STATUSES.includes(status);
}

export function canTransitionDispatchStatus(
  from: DispatchRecord['status'],
  to: DispatchRecord['status']
): boolean {
  if (from === 'completed' || from === 'cancelled') return false;
  if (from === to) return true;
  switch (from) {
    case 'searching':
      return to === 'assigned' || to === 'en_route' || to === 'cancelled';
    case 'assigned':
      return to === 'en_route' || to === 'arrived' || to === 'cancelled';
    case 'en_route':
      return to === 'arrived' || to === 'completed' || to === 'cancelled';
    case 'arrived':
      return to === 'completed' || to === 'cancelled';
    default:
      return false;
  }
}

export function generateDispatchId(): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `dsp_${ts}_${rand}`;
}

export function generateDispatchPin(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export function matchAmbulanceUnit(tier: AmbulanceTierId): AmbulanceTier {
  return TIER_CATALOG[tier] ?? TIER_CATALOG.als;
}

export function buildCreateDispatchPayload(params: {
  id: string;
  uid: string;
  tier: AmbulanceTierId;
  pickup: PickupLocationMeta;
  hospital: HospitalResult | null;
  profile: UserPrivateProfile | null;
  fallbackName?: string;
}): Omit<DispatchRecord, 'createdAtMs'> {
  const unit = matchAmbulanceUnit(params.tier);
  const lat = Math.max(-90, Math.min(90, Number(params.pickup.coords.lat)));
  const lng = Math.max(-180, Math.min(180, Number(params.pickup.coords.lng)));
  const acc =
    params.pickup.accuracyMeters !== null &&
    Number.isFinite(params.pickup.accuracyMeters)
      ? Math.max(0, Math.min(100000, Math.round(params.pickup.accuracyMeters)))
      : -1;

  const patientName = sanitizeText(
    params.profile?.fullName || params.fallbackName || 'RESQ Patient',
    80
  );
  const patientPhone = params.profile?.phoneNumber
    ? sanitizeText(`${params.profile.countryCode} ${params.profile.phoneNumber}`, 24)
    : '';
  const bloodGroup: BloodGroup = params.profile?.bloodGroup ?? 'Unknown';
  const emergencyContact = sanitizeText(params.profile?.emergencyContact || '', 80);

  return {
    id: params.id,
    uid: params.uid,
    status: 'searching',
    tier: params.tier,
    unitCode: unit.code,
    vehiclePlate: unit.vehiclePlate,
    dispatchPin: generateDispatchPin(),
    pickupLabel: sanitizeText(params.pickup.label || 'Selected location', 160) || 'Selected location',
    pickupLat: Number.isFinite(lat) ? lat : 19.076,
    pickupLng: Number.isFinite(lng) ? lng : 72.8777,
    pickupAccuracyMeters: acc,
    locationCapturedAt: Math.max(0, Math.round(params.pickup.capturedAt || Date.now())),
    hospitalId: sanitizeText(params.hospital?.id || 'nearest-emergency-center', 128) || 'nearest-emergency-center',
    hospitalName: sanitizeText(params.hospital?.name || 'Nearest Emergency Center', 160) || 'Nearest Emergency Center',
    hospitalAddress: sanitizeText(params.hospital?.address || 'Emergency triage standby', 240) || 'Emergency triage standby',
    patientName,
    patientPhone,
    bloodGroup,
    emergencyContact,
    etaSeconds: unit.etaMinutes * 60,
  };
}

const MOCK_DISPATCHES_KEY_PREFIX = 'resq_mock_dispatches_';
const MOCK_DISPATCH_EVENT = 'resq-mock-dispatches-updated';

function safeGetStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
}

function readUserDispatches(uid: string): DispatchRecord[] {
  const storage = safeGetStorage();
  if (!storage || !uid) return [];
  try {
    const raw = storage.getItem(`${MOCK_DISPATCHES_KEY_PREFIX}${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DispatchRecord[]) : [];
  } catch {
    return [];
  }
}

function writeUserDispatches(uid: string, records: DispatchRecord[]): void {
  const storage = safeGetStorage();
  if (storage && uid) {
    try {
      storage.setItem(
        `${MOCK_DISPATCHES_KEY_PREFIX}${uid}`,
        JSON.stringify(records.slice(0, 10))
      );
    } catch {
      // Ignore storage quota errors
    }
  }
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(
        new CustomEvent(MOCK_DISPATCH_EVENT, { detail: { uid } })
      );
    } catch {
      // Ignore event errors
    }
  }
}

export async function createDispatchRecord(params: {
  uid: string;
  tier: AmbulanceTierId;
  pickup: PickupLocationMeta;
  hospital: HospitalResult | null;
  profile: UserPrivateProfile | null;
  fallbackName?: string;
}): Promise<DispatchRecord> {
  const id = generateDispatchId();
  const payload = buildCreateDispatchPayload({ ...params, id });
  const createdRecord: DispatchRecord = { ...payload, createdAtMs: Date.now() };
  const existing = readUserDispatches(params.uid).filter((d) => d.id !== id);
  writeUserDispatches(params.uid, [createdRecord, ...existing]);
  publishUserDispatchForDriver(createdRecord);
  return createdRecord;
}

export async function updateDispatchLifecycle(
  uid: string,
  dispatchId: string,
  patch: {
    status: DispatchRecord['status'];
    unitCode?: string;
    vehiclePlate?: string;
    etaSeconds?: number;
    completedAt?: number;
  }
): Promise<void> {
  const existing = readUserDispatches(uid);
  const next = existing.map((item) => {
    if (item.id !== dispatchId) return item;
    return {
      ...item,
      status: patch.status,
      unitCode:
        patch.unitCode !== undefined
          ? sanitizeText(patch.unitCode, 24)
          : item.unitCode,
      vehiclePlate:
        patch.vehiclePlate !== undefined
          ? sanitizeText(patch.vehiclePlate, 24)
          : item.vehiclePlate,
      etaSeconds:
        patch.etaSeconds !== undefined
          ? Math.max(0, Math.min(7200, Math.round(patch.etaSeconds)))
          : item.etaSeconds,
      completedAt:
        patch.completedAt !== undefined
          ? Math.max(0, Math.round(patch.completedAt))
          : item.completedAt,
    };
  });
  writeUserDispatches(uid, next);
  syncUserDispatchLifecycleForDriver(dispatchId, {
    status: patch.status,
    etaSeconds: patch.etaSeconds,
  });
}

export function subscribeUserDispatches(
  uid: string,
  onData: (records: DispatchRecord[]) => void,
  _onError?: (err: unknown) => void
): () => void {
  if (!uid) {
    onData([]);
    return () => {};
  }

  onData(readUserDispatches(uid));

  if (typeof window === 'undefined') return () => {};

  const handleCustom = (event: Event) => {
    const detail = (event as CustomEvent<{ uid?: string }>).detail;
    if (!detail?.uid || detail.uid === uid) {
      onData(readUserDispatches(uid));
    }
  };
  const handleStorage = (e: StorageEvent) => {
    if (!e.key || e.key === `${MOCK_DISPATCHES_KEY_PREFIX}${uid}`) {
      onData(readUserDispatches(uid));
    }
  };

  window.addEventListener(MOCK_DISPATCH_EVENT, handleCustom);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(MOCK_DISPATCH_EVENT, handleCustom);
    window.removeEventListener('storage', handleStorage);
  };
}
