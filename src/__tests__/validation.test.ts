import { describe, expect, test } from 'bun:test';
import {
  assessLocationQuality,
  isValidEmail,
  isValidPhoneForCode,
  normalizePhoneDigits,
  sanitizeText,
} from '../utils/validation';
import {
  formatUserFriendlyError,
  mapFirebaseAuthError,
} from '../utils/userFriendlyError';

describe('validation utilities', () => {
  test('isValidEmail accepts valid addresses and rejects malformed strings', () => {
    expect(isValidEmail('patient@resq.health')).toBe(true);
    expect(isValidEmail('  alex.smith+icu@example.co.in  ')).toBe(true);
    expect(isValidEmail('no-at-symbol')).toBe(false);
    expect(isValidEmail('user@domain')).toBe(false);
    expect(isValidEmail('@domain.com')).toBe(false);
    expect(isValidEmail('')).toBe(false);
  });

  test('normalizePhoneDigits strips formatting and caps length', () => {
    expect(normalizePhoneDigits('+91 98765-43210')).toBe('919876543210');
    expect(normalizePhoneDigits('98765 43210')).toBe('9876543210');
    expect(normalizePhoneDigits('12345678901234567890')).toBe('123456789012345');
  });

  test('isValidPhoneForCode enforces country-specific minimum length', () => {
    expect(isValidPhoneForCode('9876543210', '+91')).toBe(true);
    expect(isValidPhoneForCode('98765', '+91')).toBe(false);
    expect(isValidPhoneForCode('5551234', '+1')).toBe(true);
    expect(isValidPhoneForCode('12345', '+1')).toBe(false);
    expect(isValidPhoneForCode('9876543210', '91')).toBe(false);
  });

  test('sanitizeText strips control characters and respects maxLength', () => {
    expect(sanitizeText('  John\u0000\u0007 Doe  ', 20)).toBe('John Doe');
    expect(sanitizeText('ABCDEFGHIJ', 5)).toBe('ABCDE');
  });

  test('assessLocationQuality distinguishes high, moderate, low, manual, and stale GPS', () => {
    const now = 1_700_000_000_000;
    expect(assessLocationQuality(null, now, now)).toEqual({
      quality: 'manual',
      isStale: false,
      warning: null,
    });

    const highFresh = assessLocationQuality(18, now - 10_000, now);
    expect(highFresh.quality).toBe('high');
    expect(highFresh.isStale).toBe(false);
    expect(highFresh.warning).toBeNull();

    const highStale = assessLocationQuality(18, now - 180_000, now);
    expect(highStale.quality).toBe('high');
    expect(highStale.isStale).toBe(true);
    expect(highStale.warning).toContain('older than 2 minutes');

    const low = assessLocationQuality(850, now, now);
    expect(low.quality).toBe('low');
    expect(low.warning).toContain('±850 m');
  });
});

describe('user-friendly error sanitization', () => {
  test('formatUserFriendlyError scrubs structured FirestoreErrorInfo JSON payloads', () => {
    const rawJsonError = new Error(
      JSON.stringify({
        error: 'FirebaseError: Missing or insufficient permissions',
        operationType: 'update',
        path: 'users/secretUid123/private/profile',
        authInfo: { userId: 'secretUid123', email: 'secret@example.com' },
      })
    );

    const safe = formatUserFriendlyError(rawJsonError);
    expect(safe).not.toContain('secretUid123');
    expect(safe).not.toContain('users/');
    expect(safe.toLowerCase()).toContain('session');
  });

  test('formatUserFriendlyError handles network/offline strings cleanly', () => {
    expect(
      formatUserFriendlyError(new Error('Failed to get document because the client is offline'))
    ).toContain('Network connection lost');
  });

  test('mapFirebaseAuthError translates auth codes into actionable messages', () => {
    expect(mapFirebaseAuthError({ code: 'auth/wrong-password' })).toBe(
      'Incorrect email or password.'
    );
    expect(mapFirebaseAuthError({ code: 'auth/network-request-failed' })).toContain(
      'Network error'
    );
    expect(mapFirebaseAuthError({ code: 'auth/expired-action-code' })).toContain(
      'expired'
    );
  });
});
