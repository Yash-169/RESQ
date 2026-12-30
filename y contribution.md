# Yash's Contribution (`y contribution.md`)

This document tracks all changes made on my branch before opening a pull request to `bykarthik/RESQ`.

## Summary of Changes

Disconnected all active Firebase/Firestore backend services and configuration from the repository so RESQ runs cleanly as a **frontend-only** application with typed local mock services, while keeping all UI, layouts, animations, map theme, `SlideToRequestSlider`, `DispatchBottomSheet`, `SOS 112` header pill, mobile padding, and Driver milestone celebration completely intact.

## Files Added
- `src/types/auth.ts`: Added clean frontend-only `AuthUser` interface (`uid`, `email`, `displayName`, `emailVerified`) replacing `firebase/auth`'s `User` type.
- `src/services/authService.ts`: Added local mock authentication & session persistence (`localStorage`-backed) with `subscribeAuthState`, `getCurrentAuthUser`, `signInWithEmailMock`, `signUpWithEmailMock`, `signInWithGoogleMock`, `signInWithGoogleCredentialMock`, `sendPasswordResetMock`, `resendVerificationMock`, `verifyMockEmail`, and `signOutUser`.
- `y contribution.md`: Added this contribution log.

## Files Modified
- `src/services/userProfileService.ts`: Replaced Firestore `getDoc`/`setDoc`/`updateDoc` calls with `localStorage`-backed mock persistence (`resq_mock_user_profiles`) while preserving all field validation and types.
- `src/services/dispatchService.ts`: Replaced Firestore `setDoc`/`updateDoc`/`onSnapshot` calls with `localStorage`-backed mock persistence (`resq_mock_dispatches_<uid>`) and live `CustomEvent`/`storage` listeners, preserving `TIER_CATALOG`, dispatch payload builders, and driver pool sync.
- `src/App.tsx`: Switched `onAuthStateChanged` and `firebase/auth` `User` to `subscribeAuthState` and `AuthUser`.
- `src/components/LoginScreen.tsx`, `src/components/GlassLoginCard.tsx`, `src/components/HomeScreen.tsx`, `src/components/DispatchMapScreen.tsx`: Switched `User` type import from `firebase/auth` to `AuthUser` from `src/types/auth.ts`.
- `src/components/LoginForm.tsx`, `src/components/AuthenticatedProfile.tsx`, `src/components/DriverDashboardScreen.tsx`: Replaced `firebase/auth` and `src/firebase.ts` calls with `authService` stubs and `AuthUser`.
- `eslint.config.js`: Removed `@firebase/eslint-plugin-security-rules`.
- `package.json`: Removed `firebase` and `@firebase/eslint-plugin-security-rules` dependencies.

## Files Removed
- `src/firebase.ts`
- `firebase-applet-config.json`
- `firebase-blueprint.json`
- `firestore.rules`
- `src/__tests__/securityRulesSpec.test.ts`
