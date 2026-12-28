import type { BloodGroup } from '../services/userProfileService';

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const COUNTRY_CODES = ['+91', '+1', '+44', '+65', '+971'] as const;
export const BLOOD_GROUPS: BloodGroup[] = [
  'Unknown',
  'O+',
  'O-',
  'A+',
  'A-',
  'B+',
  'B-',
  'AB+',
  'AB-',
];

export function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  return trimmed.length >= 3 && trimmed.length <= 160 && EMAIL_REGEX.test(trimmed);
}

export function normalizePhoneDigits(raw: string): string {
  return raw.replace(/[^\d]/g, '').slice(0, 15);
}

export function isValidPhoneForCode(digits: string, countryCode: string): boolean {
  const clean = normalizePhoneDigits(digits);
  if (!/^\+[0-9]{1,5}$/.test(countryCode.trim())) return false;
  const minLen = countryCode === '+91' ? 10 : 6;
  return clean.length >= minLen && clean.length <= 15;
}

export function sanitizeText(value: string, maxLength: number): string {
  return value.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLength);
}

export type LocationQuality = 'high' | 'moderate' | 'low' | 'manual';

export function assessLocationQuality(
  accuracyMeters: number | null | undefined,
  capturedAt: number | null | undefined,
  nowMs = Date.now()
): {
  quality: LocationQuality;
  isStale: boolean;
  warning: string | null;
} {
  if (accuracyMeters === null || accuracyMeters === undefined || accuracyMeters < 0) {
    return { quality: 'manual', isStale: false, warning: null };
  }

  const isStale =
    typeof capturedAt === 'number' &&
    capturedAt > 0 &&
    nowMs - capturedAt > 120_000;

  if (accuracyMeters > 500) {
    return {
      quality: 'low',
      isStale,
      warning: `GPS accuracy is low (±${Math.round(accuracyMeters)} m). Tap the map or search to refine your exact pickup point.`,
    };
  }

  if (accuracyMeters > 100) {
    return {
      quality: 'moderate',
      isStale,
      warning: isStale
        ? 'GPS fix is older than 2 minutes. Refresh GPS or verify your pin.'
        : null,
    };
  }

  return {
    quality: 'high',
    isStale,
    warning: isStale
      ? 'GPS fix is older than 2 minutes. Tap GPS to refresh coordinates.'
      : null,
  };
}
