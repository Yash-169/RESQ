import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { PhoneCall, ShieldCheck, Truck } from 'lucide-react';
import type { PortalRole } from '../services/portalRole';
import type { UserPrivateProfile } from '../services/userProfileService';
import { BrandHeader } from './BrandHeader';
import { GlassLoginCard } from './GlassLoginCard';
import type { AuthViewMode } from './LoginForm';

interface LoginScreenProps {
  authReady: boolean;
  currentUser: User | null;
  profile: UserPrivateProfile | null;
  loadingProfile: boolean;
  portalRole: PortalRole;
  onPortalRoleChange: (nextRole: PortalRole) => void;
  onProfileSaved: (saved: UserPrivateProfile) => void;
  onSkipOnboarding?: () => void;
  onVerificationComplete: () => Promise<void>;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  authReady,
  currentUser,
  profile,
  loadingProfile,
  portalRole,
  onPortalRoleChange,
  onProfileSaved,
  onSkipOnboarding,
  onVerificationComplete,
}) => {
  const [mode, setMode] = useState<AuthViewMode>('login');

  useEffect(() => {
    if (currentUser && !currentUser.emailVerified) {
      setMode('verify-email');
    } else if (!currentUser) {
      setMode((prev) => (prev === 'verify-email' ? 'login' : prev));
    }
  }, [currentUser]);

  return (
    <div className="no-scrollbar h-full w-full overflow-y-auto bg-black text-white flex flex-col">
      <header className="w-full px-4 sm:px-6 pt-[calc(1.1rem+env(safe-area-inset-top))] pb-2">
        <div className="mx-auto max-w-md flex items-center justify-between gap-3">
          <BrandHeader />
          <a
            href="tel:112"
            aria-label="Call Emergency 112"
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-red-500/35 bg-red-500/12 px-3.5 text-[12.5px] font-semibold tracking-wide text-red-300 tabular-nums transition-colors hover:bg-red-500/20 hover:text-white whitespace-nowrap"
          >
            <PhoneCall className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>SOS 112</span>
          </a>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-4">
        <div
          role="radiogroup"
          aria-label="Select portal role"
          className="mb-5 grid grid-cols-2 gap-1 rounded-2xl border border-white/[0.1] bg-[#121216] p-1 shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
        >
          <button
            type="button"
            role="radio"
            aria-checked={portalRole === 'user'}
            onClick={() => onPortalRoleChange('user')}
            className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold whitespace-nowrap transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 ${
              portalRole === 'user'
                ? 'bg-white text-black shadow-[0_2px_10px_rgba(255,255,255,0.18)]'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Patient / User</span>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={portalRole === 'driver'}
            onClick={() => onPortalRoleChange('driver')}
            className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold whitespace-nowrap transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E11920] ${
              portalRole === 'driver'
                ? 'bg-[#E11920] text-white shadow-[0_4px_14px_rgba(225,25,32,0.42)]'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Truck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Ambulance Driver</span>
          </button>
        </div>

        <GlassLoginCard
          authReady={authReady}
          currentUser={currentUser}
          mode={mode}
          onModeChange={setMode}
          portalRole={portalRole}
          profile={profile}
          loadingProfile={loadingProfile}
          onProfileSaved={onProfileSaved}
          onSkipOnboarding={onSkipOnboarding}
          onVerificationComplete={onVerificationComplete}
        />
      </main>
    </div>
  );
};
