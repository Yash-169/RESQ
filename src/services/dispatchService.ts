import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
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
  const path = `users/${params.uid}/dispatches/${id}`;

  try {
    await setDoc(doc(db, 'users', params.uid, 'dispatches', id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const createdRecord: DispatchRecord = { ...payload, createdAtMs: Date.now() };
    publishUserDispatchForDriver(createdRecord);
    return createdRecord;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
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
  const path = `users/${uid}/dispatches/${dispatchId}`;
  const updateBody: Record<string, unknown> = {
    status: patch.status,
    updatedAt: serverTimestamp(),
  };

  if (patch.unitCode !== undefined) {
    updateBody.unitCode = sanitizeText(patch.unitCode, 24);
  }
  if (patch.vehiclePlate !== undefined) {
    updateBody.vehiclePlate = sanitizeText(patch.vehiclePlate, 24);
  }
  if (patch.etaSeconds !== undefined) {
    updateBody.etaSeconds = Math.max(0, Math.min(7200, Math.round(patch.etaSeconds)));
  }
  if (patch.completedAt !== undefined) {
    updateBody.completedAt = Math.max(0, Math.round(patch.completedAt));
  }

  try {
    await updateDoc(doc(db, 'users', uid, 'dispatches', dispatchId), updateBody);
    syncUserDispatchLifecycleForDriver(dispatchId, {
      status: patch.status,
      etaSeconds: patch.etaSeconds,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeUserDispatches(
  uid: string,
  onData: (records: DispatchRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  if (!uid) {
    onData([]);
    return () => {};
  }
  const path = `users/${uid}/dispatches`;
  const q = query(
    collection(db, 'users', uid, 'dispatches'),
    orderBy('createdAt', 'desc'),
    limit(10)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: DispatchRecord[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        const createdTs = d.createdAt as Timestamp | undefined;
        const rawLat = Number(d.pickupLat);
        const rawLng = Number(d.pickupLng);
        const safeLat = Number.isFinite(rawLat)
          ? Math.max(-90, Math.min(90, rawLat))
          : 19.076;
        const safeLng = Number.isFinite(rawLng)
          ? Math.max(-180, Math.min(180, rawLng))
          : 72.8777;
        return {
          id: String(d.id ?? docSnap.id),
          uid: String(d.uid ?? uid),
          status: (d.status as DispatchRecord['status']) ?? 'searching',
          tier: (d.tier as AmbulanceTierId) ?? 'als',
          unitCode: String(d.unitCode ?? 'ALS-04'),
          vehiclePlate: String(d.vehiclePlate ?? 'MH 01 EM 4092'),
          dispatchPin: String(d.dispatchPin ?? '4829'),
          pickupLabel: String(d.pickupLabel ?? 'Selected location'),
          pickupLat: safeLat,
          pickupLng: safeLng,
          pickupAccuracyMeters: Number.isFinite(Number(d.pickupAccuracyMeters))
            ? Number(d.pickupAccuracyMeters)
            : -1,
          locationCapturedAt: Number(d.locationCapturedAt ?? Date.now()),
          hospitalId: String(d.hospitalId ?? 'nearest-emergency-center'),
          hospitalName: String(d.hospitalName ?? 'Nearest Emergency Center'),
          hospitalAddress: String(d.hospitalAddress ?? ''),
          patientName: String(d.patientName ?? 'RESQ Patient'),
          patientPhone: String(d.patientPhone ?? ''),
          bloodGroup: (d.bloodGroup as BloodGroup) ?? 'Unknown',
          emergencyContact: String(d.emergencyContact ?? ''),
          etaSeconds: Number.isFinite(Number(d.etaSeconds))
            ? Math.max(0, Number(d.etaSeconds))
            : 0,
          completedAt:
            typeof d.completedAt === 'number' ? d.completedAt : undefined,
          createdAtMs:
            createdTs && typeof createdTs.toMillis === 'function'
              ? createdTs.toMillis()
              : Number(d.locationCapturedAt ?? Date.now()),
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (structuredError) {
        onError?.(structuredError);
      }
    }
  );
}
