import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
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

function profileDocPath(uid: string): string {
  return `users/${uid}/private/profile`;
}

export async function fetchUserPrivateProfile(
  uid: string
): Promise<UserPrivateProfile | null> {
  const path = profileDocPath(uid);
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'profile'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      uid: String(data.uid ?? uid),
      fullName: String(data.fullName ?? ''),
      email: String(data.email ?? ''),
      countryCode: String(data.countryCode ?? '+91'),
      phoneNumber: String(data.phoneNumber ?? ''),
      profileMode: (data.profileMode as ProfileMode) ?? 'patient',
      bloodGroup: (data.bloodGroup as BloodGroup) ?? 'Unknown',
      emergencyContact: data.emergencyContact
        ? String(data.emergencyContact)
        : '',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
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

  const path = profileDocPath(profile.uid);
  const ref = doc(db, 'users', profile.uid, 'private', 'profile');

  if (!isExisting) {
    try {
      await setDoc(ref, {
        uid: profile.uid,
        fullName: trimmedName,
        email: trimmedEmail,
        countryCode: cleanCode,
        phoneNumber: cleanPhone,
        profileMode: profile.profileMode,
        bloodGroup: profile.bloodGroup ?? 'Unknown',
        emergencyContact: trimmedContact,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    return;
  }

  try {
    await updateDoc(ref, {
      fullName: trimmedName,
      countryCode: cleanCode,
      phoneNumber: cleanPhone,
      profileMode: profile.profileMode,
      bloodGroup: profile.bloodGroup ?? 'Unknown',
      emergencyContact: trimmedContact,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
