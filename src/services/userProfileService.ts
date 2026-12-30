import {
  isValidPhoneForCode,
  normalizePhoneDigits,
  sanitizeText,
} from '../utils/validation';

export type ProfileMode = 'patient' | 'responder' | 'hospital';
export type BloodGroup =
  | 'Unknown'
  | 'A+'
  | 'A-'
  | 'B+'
  | 'B-'
  | 'AB+'
  | 'AB-'
  | 'O+'
  | 'O-';

export interface UserPrivateProfile {
  uid: string;
  fullName: string;
  email: string;
  countryCode: string;
  phoneNumber: string;
  profileMode: ProfileMode;
  bloodGroup?: BloodGroup;
  emergencyContact?: string;
}

export const PROFILE_CONSTRAINTS = {
  fullNameMin: 2,
  fullNameMax: 80,
  emailMax: 160,
  countryCodePattern: /^\+[0-9]{1,5}$/,
  phonePattern: /^[0-9]{6,15}$/,
  emergencyContactMax: 80,
};

const MOCK_PROFILES_KEY = 'resq_mock_user_profiles';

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

function readAllMockProfiles(): Record<string, UserPrivateProfile> {
  const storage = safeGetStorage();
  if (!storage) return {};
  try {
    const raw = storage.getItem(MOCK_PROFILES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeAllMockProfiles(profiles: Record<string, UserPrivateProfile>): void {
  const storage = safeGetStorage();
  if (!storage) return;
  try {
    storage.setItem(MOCK_PROFILES_KEY, JSON.stringify(profiles));
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchUserPrivateProfile(
  uid: string
): Promise<UserPrivateProfile | null> {
  const profiles = readAllMockProfiles();
  const data = profiles[uid];
  if (!data) return null;
  return {
    uid: String(data.uid ?? uid),
    fullName: String(data.fullName ?? ''),
    email: String(data.email ?? ''),
    countryCode: String(data.countryCode ?? '+91'),
    phoneNumber: String(data.phoneNumber ?? ''),
    profileMode: (data.profileMode as ProfileMode) ?? 'patient',
    bloodGroup: (data.bloodGroup as BloodGroup) ?? 'Unknown',
    emergencyContact: data.emergencyContact ? String(data.emergencyContact) : '',
  };
}

export async function saveUserPrivateProfile(
  profile: UserPrivateProfile,
  isExisting: boolean
): Promise<void> {
  const trimmedName = sanitizeText(profile.fullName, PROFILE_CONSTRAINTS.fullNameMax);
  const trimmedEmail = sanitizeText(profile.email, PROFILE_CONSTRAINTS.emailMax);
  const cleanCode = profile.countryCode.trim();
  const cleanPhone = normalizePhoneDigits(profile.phoneNumber);
  const trimmedContact = sanitizeText(
    profile.emergencyContact ?? '',
    PROFILE_CONSTRAINTS.emergencyContactMax
  );

  if (trimmedName.length < PROFILE_CONSTRAINTS.fullNameMin) {
    throw new Error('Full name must be at least 2 characters.');
  }
  if (!PROFILE_CONSTRAINTS.countryCodePattern.test(cleanCode)) {
    throw new Error('Select a valid country dialing code.');
  }
  if (!isValidPhoneForCode(cleanPhone, cleanCode)) {
    throw new Error(
      cleanCode === '+91'
        ? 'Enter a valid 10-digit mobile number.'
        : 'Enter a valid mobile number (6 to 15 digits).'
    );
  }
  if (!isExisting && trimmedEmail.length < 3) {
    throw new Error('A verified account email is required to save Medical ID.');
  }

  const profiles = readAllMockProfiles();
  const existing = profiles[profile.uid];
  profiles[profile.uid] = {
    uid: profile.uid,
    fullName: trimmedName,
    email: existing?.email || trimmedEmail,
    countryCode: cleanCode,
    phoneNumber: cleanPhone,
    profileMode: profile.profileMode,
    bloodGroup: profile.bloodGroup ?? 'Unknown',
    emergencyContact: trimmedContact,
  };
  writeAllMockProfiles(profiles);
}
