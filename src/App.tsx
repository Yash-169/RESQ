import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { DriverDashboardScreen } from './components/DriverDashboardScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeScreen, type HomeSubView } from './components/HomeScreen';
import { LoginScreen } from './components/LoginScreen';
import { PostLoginLoader } from './components/PostLoginLoader';
import { ResqLaunchSequence } from './components/ResqLaunchSequence';
import { ResqPinIntro } from './components/ResqPinIntro';
import { auth } from './firebase';
import {
  hasStoredPortalRole,
  portalRoleToProfileMode,
  profileModeToPortalRole,
  readStoredPortalRole,
  writeStoredPortalRole,
  type PortalRole,
} from './services/portalRole';
import {
  fetchUserPrivateProfile,
  saveUserPrivateProfile,
  type UserPrivateProfile,
} from './services/userProfileService';
import type { AmbulanceTierId } from './types/dispatch';

export default function App() {
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [, setAuthRevision] = useState(0);
  const [profile, setProfile] = useState<UserPrivateProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [skippedOnboarding, setSkippedOnboarding] = useState(false);
  const [launchComplete, setLaunchComplete] = useState(false);
  const [hasPlayedIntro, setHasPlayedIntro] = useState(false);
  const [portalRole, setPortalRole] = useState<PortalRole>(() =>
    readStoredPortalRole()
  );
  const [homeView, setHomeView] = useState<HomeSubView>('home');
  const [selectedTier, setSelectedTier] = useState<AmbulanceTierId>('als');

  useEffect(() => {
    const handleQuota = () => setQuotaExceeded(true);
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('gmp-quota-exceeded', handleQuota);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', handleQuota);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const handlePortalRoleChange = useCallback((nextRole: PortalRole) => {
    setPortalRole(nextRole);
    writeStoredPortalRole(nextRole);
  }, []);

  const loadProfileForUser = async (user: User) => {
    setLoadingProfile(true);
    try {
      const fetched = await fetchUserPrivateProfile(user.uid);
      setProfile(fetched);
      if (fetched && !hasStoredPortalRole()) {
        const derivedRole = profileModeToPortalRole(fetched.profileMode);
        setPortalRole(derivedRole);
        writeStoredPortalRole(derivedRole);
      }
    } catch (err) {
      console.error('Failed to load user profile:', err);
      setProfile(null);
    } finally {
      setLoadingProfile(false);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthReady(true);

      if (user && user.emailVerified) {
        void loadProfileForUser(user);
      } else {
        setProfile(null);
        setSkippedOnboarding(false);
        setHomeView('home');
      }
    });

    return unsubscribe;
  }, []);

  const isVerifiedSignedIn = Boolean(
    authReady && currentUser && currentUser.emailVerified
  );
  const isBootHydrating = !authReady || (isVerifiedSignedIn && loadingProfile);
  const ready = !isBootHydrating;
  const showHomeScreen =
    isVerifiedSignedIn && !loadingProfile && (Boolean(profile) || skippedOnboarding);

  const handleLaunchComplete = useCallback(() => {
    setLaunchComplete(true);
  }, []);

  const handleIntroComplete = useCallback(() => {
    setHasPlayedIntro(true);
  }, []);

  return (
    <ErrorBoundary>
      {!launchComplete && !hasPlayedIntro && (
        <ResqLaunchSequence onComplete={handleLaunchComplete} />
      )}
      {!hasPlayedIntro && !launchComplete && ready && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[9998] bg-[#CFD8E3] bg-[linear-gradient(180deg,#CFD8E3_0%,#DDE4EE_55%,#C8D3E0_100%)]"
        />
      )}
      {launchComplete && ready && !hasPlayedIntro && (
        <ResqPinIntro
          backdrop="slate-mist"
          speed="balanced"
          onComplete={handleIntroComplete}
        />
      )}
      <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#CFD8E3] bg-[linear-gradient(180deg,#CFD8E3_0%,#DDE4EE_55%,#C8D3E0_100%)] text-[#0F172A]">
        {!isOnline && (
          <div
            role="status"
            className="shrink-0 bg-[#1A0D10]/95 border-b border-red-500/35 text-red-200 px-4 pt-[calc(0.375rem+env(safe-area-inset-top))] pb-1.5 text-[12px] text-center z-[60] backdrop-blur-sm"
          >
            Offline mode · Live sync resumes on reconnect · Call{' '}
            <a href="tel:112" className="underline font-semibold tabular-nums text-white">
              112
            </a>{' '}
            if urgent
          </div>
        )}

        {quotaExceeded && (
          <div
            className={`shrink-0 bg-[#17120A]/95 border-b border-amber-500/30 text-amber-200 px-4 pb-1.5 text-[12px] text-center z-50 backdrop-blur-sm ${
              !isOnline ? 'pt-1.5' : 'pt-[calc(0.375rem+env(safe-area-inset-top))]'
            }`}
          >
            <span>
              Maps quota reached ·{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-white hover:text-amber-100"
              >
                Manage API billing
              </a>
            </span>
          </div>
        )}

        <div className="relative flex-1 min-h-0 w-full overflow-hidden">
          {!ready ? (
            <PostLoginLoader />
          ) : showHomeScreen && currentUser ? (
            portalRole === 'driver' ? (
              <DriverDashboardScreen
                user={currentUser}
                profile={profile}
                onSwitchToUserMode={() => {
                  handlePortalRoleChange('user');
                  setHomeView('home');
                  if (profile && profile.profileMode !== 'patient') {
                    const updatedProfile: UserPrivateProfile = {
                      ...profile,
                      profileMode: portalRoleToProfileMode('user'),
                    };
                    setProfile(updatedProfile);
                    saveUserPrivateProfile(updatedProfile, true).catch(() => {});
                  }
                }}
              />
            ) : (
              <HomeScreen
                user={currentUser}
                profile={profile}
                loadingProfile={loadingProfile}
                onProfileSaved={(saved) => setProfile(saved)}
                activeView={homeView}
                onNavigate={setHomeView}
                selectedTier={selectedTier}
                onSelectTier={setSelectedTier}
              />
            )
          ) : (
            <LoginScreen
              authReady={authReady}
              currentUser={currentUser}
              profile={profile}
              loadingProfile={loadingProfile}
              portalRole={portalRole}
              onPortalRoleChange={handlePortalRoleChange}
              onProfileSaved={(saved) => {
                setProfile(saved);
                if (saved.profileMode === 'responder') {
                  handlePortalRoleChange('driver');
                }
              }}
              onSkipOnboarding={() => setSkippedOnboarding(true)}
              onVerificationComplete={async () => {
                if (auth.currentUser && auth.currentUser.emailVerified) {
                  await auth.currentUser.getIdToken(true);
                  setCurrentUser(auth.currentUser);
                  setAuthRevision((r) => r + 1);
                  await loadProfileForUser(auth.currentUser);
                }
              }}
            />
          )}
        </div>
      </div>
    </ErrorBoundary>
  );
}
