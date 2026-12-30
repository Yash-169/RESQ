import React from 'react';
import type { AuthUser } from '../types/auth';
import type { PortalRole } from '../services/portalRole';
import type { UserPrivateProfile } from '../services/userProfileService';
import { AuthenticatedProfile } from './AuthenticatedProfile';
import { LoginForm, type AuthViewMode } from './LoginForm';
import { ResqPinLoaderMark } from './PostLoginLoader';

const HEADER_COPY: Record<
  PortalRole,
  Record<AuthViewMode, { title: string; subtitle: string }>
> = {
  user: {
    login: {
      title: 'What’s your email?',
      subtitle: 'Sign in to request emergency ambulance dispatch.',
    },
    signup: {
      title: 'Create your account',
      subtitle: 'Save your mobile number for faster paramedic coordination.',
    },
    forgot: {
      title: 'Reset password',
      subtitle: 'We’ll send a reset link to your email address.',
    },
    'verify-email': {
      title: 'Check your inbox',
      subtitle: 'Confirm your email address to activate your account.',
    },
  },
  driver: {
    login: {
      title: 'Driver sign in',
      subtitle: 'Sign in to go online and accept live ambulance dispatches.',
    },
    signup: {
      title: 'Register unit crew',
      subtitle: 'Create your ambulance driver account to receive live requests.',
    },
    forgot: {
      title: 'Reset password',
      subtitle: 'We’ll send a reset link to your driver email address.',
    },
    'verify-email': {
      title: 'Check your inbox',
      subtitle: 'Confirm your email address to activate your driver portal.',
    },
  },
};

interface GlassLoginCardProps {
  authReady: boolean;
  currentUser: AuthUser | null;
  mode: AuthViewMode;
  onModeChange: (nextMode: AuthViewMode) => void;
  portalRole: PortalRole;
  profile: UserPrivateProfile | null;
  loadingProfile: boolean;
  onProfileSaved: (saved: UserPrivateProfile) => void;
  onSkipOnboarding?: () => void;
  onVerificationComplete: () => Promise<void>;
}

export const GlassLoginCard: React.FC<GlassLoginCardProps> = ({
  authReady,
  currentUser,
  mode,
  onModeChange,
  portalRole,
  profile,
  loadingProfile,
  onProfileSaved,
  onSkipOnboarding,
  onVerificationComplete,
}) => {
  const isAuthenticatedAndVerified = Boolean(
    authReady && currentUser && currentUser.emailVerified
  );

  if (!authReady) {
    return (
      <div
        className="flex min-h-[240px] items-center justify-center"
        role="status"
        aria-label="Loading RESQ"
      >
        <ResqPinLoaderMark width={56} height={63} tone="dark" />
      </div>
    );
  }

  if (isAuthenticatedAndVerified && currentUser) {
    return (
      <section className="resq-fade-up w-full rounded-2xl bg-[#111113] border border-white/[0.08] p-4 sm:p-6">
        <AuthenticatedProfile
          user={currentUser}
          profile={profile}
          loadingProfile={loadingProfile}
          portalRole={portalRole}
          onProfileSaved={onProfileSaved}
          onSkipOnboarding={onSkipOnboarding}
        />
      </section>
    );
  }

  const copy = HEADER_COPY[portalRole][mode];

  return (
    <section
      key={`${portalRole}-${mode}`}
      aria-labelledby="resq-login-heading"
      className="resq-fade-up w-full"
    >
      <div className="mb-6">
        <h1
          id="resq-login-heading"
          className="font-[family-name:var(--font-display)] text-[24px] font-semibold tracking-tight text-white"
        >
          {copy.title}
        </h1>
        <p className="mt-1.5 text-[14px] text-zinc-400">
          {copy.subtitle}
        </p>
      </div>

      <LoginForm
        mode={mode}
        onModeChange={onModeChange}
        portalRole={portalRole}
        unverifiedUser={currentUser}
        onVerificationComplete={onVerificationComplete}
      />
    </section>
  );
};
