import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import { signOut } from 'firebase/auth';
import { LogOut } from 'lucide-react';
import { auth } from '../firebase';
import {
  portalRoleToProfileMode,
  type PortalRole,
} from '../services/portalRole';
import {
  saveUserPrivateProfile,
  type BloodGroup,
  type UserPrivateProfile,
} from '../services/userProfileService';
import { formatUserFriendlyError } from '../utils/userFriendlyError';
import {
  BLOOD_GROUPS,
  COUNTRY_CODES,
  isValidPhoneForCode,
  normalizePhoneDigits,
  sanitizeText,
} from '../utils/validation';
import { ResqPinLoaderMark } from './PostLoginLoader';

interface AuthenticatedProfileProps {
  user: User;
  profile: UserPrivateProfile | null;
  loadingProfile: boolean;
  portalRole?: PortalRole;
  onProfileSaved: (saved: UserPrivateProfile) => void;
  onSkipOnboarding?: () => void;
}

export const AuthenticatedProfile: React.FC<AuthenticatedProfileProps> = ({
  user,
  profile,
  loadingProfile,
  portalRole = 'user',
  onProfileSaved,
  onSkipOnboarding,
}) => {
  const [editing, setEditing] = useState(!profile);
  const [fullName, setFullName] = useState(
    profile?.fullName || user.displayName || ''
  );
  const [countryCode, setCountryCode] = useState(profile?.countryCode || '+91');
  const [phoneNumber, setPhoneNumber] = useState(profile?.phoneNumber || '');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>(
    profile?.bloodGroup || 'Unknown'
  );
  const [emergencyContact, setEmergencyContact] = useState(
    profile?.emergencyContact || ''
  );
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: 'error' | 'success';
    text: string;
  } | null>(null);

  const resetFormToProfile = React.useCallback(() => {
    setFullName(profile?.fullName || user.displayName || '');
    setCountryCode(profile?.countryCode || '+91');
    setPhoneNumber(profile?.phoneNumber || '');
    setBloodGroup(profile?.bloodGroup ?? 'Unknown');
    setEmergencyContact(profile?.emergencyContact ?? '');
  }, [profile, user.displayName]);

  React.useEffect(() => {
    if (profile) {
      resetFormToProfile();
      setEditing(false);
    } else if (!loadingProfile) {
      setEditing(true);
    }
  }, [profile, loadingProfile, resetFormToProfile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setFeedback(null);

    const cleanName = sanitizeText(fullName, 80);
    if (cleanName.length < 2) {
      setFeedback({
        tone: 'error',
        text: 'Enter your full name (at least 2 characters).',
      });
      return;
    }

    const cleanPhone = normalizePhoneDigits(phoneNumber);
    if (!isValidPhoneForCode(cleanPhone, countryCode)) {
      setFeedback({
        tone: 'error',
        text:
          countryCode === '+91'
            ? 'Enter a 10-digit mobile number.'
            : 'Enter a valid mobile number.',
      });
      return;
    }

    setSaving(true);
    try {
      const nextProfile: UserPrivateProfile = {
        uid: user.uid,
        fullName: cleanName,
        email: user.email || '',
        countryCode,
        phoneNumber: cleanPhone,
        profileMode: profile?.profileMode || portalRoleToProfileMode(portalRole),
        bloodGroup,
        emergencyContact: sanitizeText(emergencyContact, 80),
      };
      await saveUserPrivateProfile(nextProfile, Boolean(profile));
      onProfileSaved(nextProfile);
      setEditing(false);
      setFeedback({
        tone: 'success',
        text: 'Medical ID updated.',
      });
    } catch (error) {
      setFeedback({
        tone: 'error',
        text: formatUserFriendlyError(error, 'Unable to save Medical ID. Please retry.'),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    setFeedback(null);
    try {
      await signOut(auth);
    } catch (error) {
      setFeedback({
        tone: 'error',
        text: formatUserFriendlyError(error, 'Unable to sign out right now.'),
      });
    } finally {
      setSigningOut(false);
    }
  };

  if (loadingProfile) {
    return (
      <div className="py-10 text-center space-y-2" role="status" aria-label="Loading account">
        <div className="flex justify-center">
          <ResqPinLoaderMark width={48} height={54} tone="dark" />
        </div>
        <p className="text-sm text-zinc-400">Loading account…</p>
      </div>
    );
  }

  const displayName = profile?.fullName || user.displayName || 'RESQ Member';

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate font-[family-name:var(--font-display)] text-[18px] font-semibold text-white">
            {displayName}
          </h2>
          <p className="truncate text-[13px] text-zinc-400">{user.email}</p>
        </div>

        <button
          type="button"
          onClick={handleSignOut}
          disabled={signingOut}
          className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-[#1B1B1E] px-3.5 text-[13px] font-medium text-zinc-300 hover:bg-[#27272A] hover:text-white disabled:opacity-50 cursor-pointer shrink-0 whitespace-nowrap"
        >
          <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{signingOut ? 'Signing out…' : 'Sign out'}</span>
        </button>
      </div>

      {editing ? (
        <form
          key="edit-profile"
          onSubmit={handleSave}
          noValidate
          className="resq-fade-up space-y-3"
        >
          {!profile && (
            <p className="text-[13px] text-zinc-400">
              Add your mobile number and Medical ID for paramedics.
            </p>
          )}

          <div>
            <label htmlFor="profile-name" className="block text-[12px] text-zinc-400 mb-1">
              Full name
            </label>
            <input
              id="profile-name"
              type="text"
              autoComplete="name"
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                if (feedback) setFeedback(null);
              }}
              placeholder="Full name"
              className="h-11 w-full rounded-xl bg-[#1B1B1E] border border-transparent px-3.5 text-[14px] text-white placeholder-zinc-400 focus:border-white focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="profile-phone" className="block text-[12px] text-zinc-400 mb-1">
              Mobile number
            </label>
            <div className="flex items-center h-11 rounded-xl bg-[#1B1B1E] border border-transparent focus-within:border-white">
              <select
                aria-label="Country code"
                value={countryCode}
                onChange={(e) => {
                  setCountryCode(e.target.value);
                  if (feedback) setFeedback(null);
                }}
                className="h-full bg-transparent pl-3 pr-1.5 text-[13px] font-medium text-white focus:outline-none cursor-pointer"
              >
                {COUNTRY_CODES.map((code) => (
                  <option key={code} value={code} className="bg-[#111113] text-white">
                    {code}
                  </option>
                ))}
              </select>
              <span aria-hidden="true" className="h-4 w-px bg-white/10" />
              <input
                id="profile-phone"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                value={phoneNumber}
                onChange={(e) => {
                  setPhoneNumber(normalizePhoneDigits(e.target.value));
                  if (feedback) setFeedback(null);
                }}
                placeholder="Mobile number"
                className="h-full w-full min-w-0 bg-transparent px-3 text-[14px] text-white placeholder-zinc-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label htmlFor="profile-blood" className="block text-[12px] text-zinc-400 mb-1">
                Blood group
              </label>
              <select
                id="profile-blood"
                value={bloodGroup}
                onChange={(e) => {
                  setBloodGroup(e.target.value as BloodGroup);
                  if (feedback) setFeedback(null);
                }}
                className="h-11 w-full rounded-xl bg-[#1B1B1E] border border-transparent px-3 text-[13px] text-white focus:border-white focus:outline-none cursor-pointer"
              >
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg} className="bg-[#111113] text-white">
                    {bg === 'Unknown' ? 'Not set' : bg}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label htmlFor="profile-ice" className="block text-[12px] text-zinc-400 mb-1">
                Emergency contact
              </label>
              <input
                id="profile-ice"
                type="text"
                value={emergencyContact}
                onChange={(e) => {
                  setEmergencyContact(e.target.value.slice(0, 80));
                  if (feedback) setFeedback(null);
                }}
                placeholder="Name or phone"
                className="h-11 w-full rounded-xl bg-[#1B1B1E] border border-transparent px-3 text-[13px] text-white placeholder-zinc-400 focus:border-white focus:outline-none"
              />
            </div>
          </div>

          {feedback && (
            <div
              role={feedback.tone === 'error' ? 'alert' : 'status'}
              className={`rounded-xl px-3 py-2 text-[13px] ${
                feedback.tone === 'error'
                  ? 'bg-red-500/12 text-red-300 border border-red-500/25'
                  : 'bg-emerald-500/12 text-emerald-300 border border-emerald-500/25'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <div className="flex gap-2.5 pt-1">
            {profile ? (
              <button
                type="button"
                onClick={() => {
                  resetFormToProfile();
                  setEditing(false);
                  setFeedback(null);
                }}
                className="h-11 flex-1 rounded-xl bg-[#1B1B1E] text-[14px] font-medium text-zinc-300 hover:bg-[#27272A] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            ) : (
              onSkipOnboarding && (
                <button
                  type="button"
                  onClick={onSkipOnboarding}
                  className="h-11 flex-1 rounded-xl bg-[#1B1B1E] text-[14px] font-medium text-zinc-300 hover:bg-[#27272A] hover:text-white cursor-pointer"
                >
                  {portalRole === 'driver' ? 'Continue to unit' : 'Skip to map'}
                </button>
              )
            )}
            <button
              type="submit"
              disabled={saving}
              className="h-11 flex-[1.5] rounded-xl bg-white text-black text-[14px] font-semibold transition-all duration-150 hover:bg-zinc-200 active:scale-[0.985] disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
      ) : (
        <div key="view-profile" className="resq-fade-up space-y-4">
          <div className="divide-y divide-white/[0.06] rounded-xl bg-[#1B1B1E] px-4 text-[14px]">
            <div className="flex items-center justify-between py-3">
              <span className="text-zinc-400">Mobile</span>
              <span className="font-medium tabular-nums text-white">
                {profile?.countryCode} {profile?.phoneNumber}
              </span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="text-zinc-400">Blood group</span>
              <span className="font-medium text-white">
                {profile?.bloodGroup || 'Not set'}
              </span>
            </div>
            {profile?.emergencyContact && (
              <div className="flex items-center justify-between gap-3 py-3">
                <span className="text-zinc-400 shrink-0">Emergency contact</span>
                <span className="truncate font-medium text-white">
                  {profile.emergencyContact}
                </span>
              </div>
            )}
          </div>

          {feedback && (
            <div
              role="status"
              className="rounded-xl bg-emerald-500/12 border border-emerald-500/25 px-3 py-2 text-[13px] text-emerald-300"
            >
              {feedback.text}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setEditing(true);
              setFeedback(null);
            }}
            className="h-11 w-full rounded-xl bg-[#1B1B1E] text-[14px] font-medium text-white transition-all duration-150 hover:bg-[#27272A] active:scale-[0.985] cursor-pointer"
          >
            Edit Medical ID
          </button>
        </div>
      )}
    </div>
  );
};
