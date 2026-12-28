import type { BloodGroup } from '../services/userProfileService';
import type { NormalizedRouteGeometry } from '../utils/routeGeometry';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export type LocationSource = 'default' | 'gps' | 'search' | 'map_pin';

export interface PickupLocationMeta {
  coords: LatLngPoint;
  label: string;
  source: LocationSource;
  accuracyMeters: number | null;
  capturedAt: number;
}

export interface HospitalResult {
  id: string;
  name: string;
  address: string;
  location: LatLngPoint;
  straightLineMeters: number;
}

export type AmbulanceTierId = 'bls' | 'als' | 'icu';

export interface AmbulanceTier {
  id: AmbulanceTierId;
  code: string;
  name: string;
  subtitle: string;
  etaMinutes: number;
  rateLabel: string;
  crewSummary: string;
  vehiclePlate: string;
}

export interface RouteTelemetry {
  distanceMeters: number;
  durationMillis: number;
  alternateDurationMillis: number | null;
  alternateMidpoint: LatLngPoint | null;
  primaryPath: LatLngPoint[];
  geometry: NormalizedRouteGeometry | null;
  isFallback?: boolean;
}

export type DispatchStage =
  | 'idle'
  | 'searching'
  | 'assigned'
  | 'en_route'
  | 'arrived'
  | 'completed'
  | 'cancelled';

export interface DispatchRecord {
  id: string;
  uid: string;
  status: Exclude<DispatchStage, 'idle'>;
  tier: AmbulanceTierId;
  unitCode: string;
  vehiclePlate: string;
  dispatchPin: string;
  pickupLabel: string;
  pickupLat: number;
  pickupLng: number;
  pickupAccuracyMeters: number;
  locationCapturedAt: number;
  hospitalId: string;
  hospitalName: string;
  hospitalAddress: string;
  patientName: string;
  patientPhone: string;
  bloodGroup: BloodGroup;
  emergencyContact: string;
  etaSeconds: number;
  completedAt?: number;
  createdAtMs?: number;
}

export interface StandbyUnit {
  id: string;
  unitCode: string;
  tier: AmbulanceTierId;
  position: LatLngPoint;
  heading: number;
}
