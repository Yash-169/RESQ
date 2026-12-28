import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { PhoneCall } from 'lucide-react';
import type { UserPrivateProfile } from '../services/userProfileService';
import { BrandHeader } from './BrandHeader';
import { GlassLoginCard } from './GlassLoginCard';
import type { AuthViewMode } from './LoginForm';

interface LoginScreenProps {
  authReady: boolean;
  currentUser: User | null;
  profile: UserPrivateProfile | null;
  loadingProfile: boolean;
  onProfileSaved: (saved: UserPrivateProfile) => void;
  onSkipOnboarding?: () => void;
  onVerificationComplete: () => Promise<void>;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  authReady,
  currentUser,
  profile,
  loadingProfile,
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
        <GlassLoginCard
          authReady={authReady}
          currentUser={currentUser}
          mode={mode}
          onModeChange={setMode}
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
