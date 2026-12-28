import { describe, expect, test } from 'bun:test';
import {
  buildCreateDispatchPayload,
  canTransitionDispatchStatus,
  isActiveDispatchStatus,
  matchAmbulanceUnit,
  TIER_CATALOG,
} from '../services/dispatchService';
import { haversineMeters, isQuotaOrAuthError } from '../utils/mapsQuota';

describe('dispatch workflow state & unit matching', () => {
  test('matchAmbulanceUnit returns valid unit metadata with vehicle plate', () => {
    const bls = matchAmbulanceUnit('bls');
    const als = matchAmbulanceUnit('als');
    const icu = matchAmbulanceUnit('icu');

    expect(bls.code).toBe(TIER_CATALOG.bls.code);
    expect(als.vehiclePlate).toBe('MH 01 EM 4092');
    expect(icu.etaMinutes).toBeGreaterThan(bls.etaMinutes);
  });

  test('isActiveDispatchStatus covers only non-terminal stages', () => {
    expect(isActiveDispatchStatus('searching')).toBe(true);
    expect(isActiveDispatchStatus('assigned')).toBe(true);
    expect(isActiveDispatchStatus('en_route')).toBe(true);
    expect(isActiveDispatchStatus('arrived')).toBe(true);
    expect(isActiveDispatchStatus('completed')).toBe(false);
    expect(isActiveDispatchStatus('cancelled')).toBe(false);
  });

  test('canTransitionDispatchStatus enforces monotonic lifecycle and terminal locks', () => {
    expect(canTransitionDispatchStatus('searching', 'assigned')).toBe(true);
    expect(canTransitionDispatchStatus('searching', 'cancelled')).toBe(true);
    expect(canTransitionDispatchStatus('assigned', 'en_route')).toBe(true);
    expect(canTransitionDispatchStatus('en_route', 'arrived')).toBe(true);
    expect(canTransitionDispatchStatus('arrived', 'completed')).toBe(true);

    // Terminal states cannot reopen or change
    expect(canTransitionDispatchStatus('completed', 'en_route')).toBe(false);
    expect(canTransitionDispatchStatus('completed', 'cancelled')).toBe(false);
    expect(canTransitionDispatchStatus('cancelled', 'searching')).toBe(false);
    expect(canTransitionDispatchStatus('arrived', 'searching')).toBe(false);
  });

  test('buildCreateDispatchPayload sanitizes inputs, clamps coordinates, and handles null hospital fallback', () => {
    const payload = buildCreateDispatchPayload({
      id: 'dsp_test_1',
      uid: 'uid_abc',
      tier: 'icu',
      pickup: {
        coords: { lat: 95, lng: -195 },
        label: '  Gate 4\u0000 Emergency  ',
        source: 'gps',
        accuracyMeters: 24.4,
        capturedAt: 1_700_000_000_000,
      },
      hospital: null,
      profile: {
        uid: 'uid_abc',
        fullName: 'Riya\u0007 Sharma',
        email: 'riya@example.com',
        countryCode: '+91',
        phoneNumber: '9876543210',
        profileMode: 'patient',
        bloodGroup: 'O-',
        emergencyContact: 'Arjun 9876500000',
      },
    });

    expect(payload.status).toBe('searching');
    expect(payload.pickupLat).toBe(90);
    expect(payload.pickupLng).toBe(-180);
    expect(payload.pickupAccuracyMeters).toBe(24);
    expect(payload.pickupLabel).toBe('Gate 4 Emergency');
    expect(payload.hospitalId).toBe('nearest-emergency-center');
    expect(payload.hospitalName).toBe('Nearest Emergency Center');
    expect(payload.patientName).toBe('Riya Sharma');
    expect(payload.patientPhone).toBe('+91 9876543210');
    expect(payload.bloodGroup).toBe('O-');
    expect(payload.dispatchPin).toMatch(/^[0-9]{4}$/);
  });
});

describe('maps geospatial & quota helpers', () => {
  test('haversineMeters computes accurate distance between Mumbai Central and KEM Hospital', () => {
    const dist = haversineMeters(
      { lat: 18.9712, lng: 72.8195 },
      { lat: 19.0023, lng: 72.8414 }
    );
    expect(dist).toBeGreaterThan(3500);
    expect(dist).toBeLessThan(5000);
  });

  test('isQuotaOrAuthError identifies 429 and OVER_QUERY_LIMIT errors', () => {
    expect(isQuotaOrAuthError(new Error('RESOURCE_EXHAUSTED 429'))).toBe(true);
    expect(isQuotaOrAuthError({ status: 'OVER_QUERY_LIMIT' })).toBe(true);
    expect(isQuotaOrAuthError(new Error('Generic failure'))).toBe(false);
  });
});
