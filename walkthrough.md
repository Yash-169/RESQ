# Security Summary

RESQ handles sensitive personally identifiable medical records (`UserPrivateProfile`) and real-time emergency dispatch requests (`DispatchRecord`). During the application-wide audit, all storage paths, authentication flows, validation layers, and error surfaces were hardened against unauthorized access, tampering, and sensitive-data leakage.

## Key Security Controls Enforced

1. **Authentication & Verified Ownership (`firestore.rules`, `LoginForm.tsx`, `App.tsx`)**
   - Unverified email accounts are blocked both in the UI (`verify-email` gate) and at the database boundary (`request.auth.token.email_verified == true` inside `isVerifiedOwner(userId)`).
   - Removed the `App.tsx` `{ ...auth.currentUser } as User` object spread bug that stripped Firebase `User` prototype methods (`reload`, `getIdToken`, `delete`).
   - Added a clean `handleSwitchAccount` (`signOut(auth)`) exit action on the email verification screen so unverified sessions cannot get stuck.

2. **Schema Validation, Immutability & Terminal-State Locks (`firestore.rules`, `firebase-blueprint.json`)**
   - Global default-deny safety net (`match /{document=**} { allow read, write: if false; }`) remains the root rule.
   - `/users/{userId}/private/{docId}` (`docId == 'profile'`): allows `get`, `create`, and `update` only for the verified owner with strict key allowlists, server timestamp checks (`request.time`), immutable `uid`/`email`/`createdAt`, `allow list: if false`, and `allow delete: if false`.
   - `/users/{userId}/dispatches/{dispatchId}`:
     - `create` requires `status == 'searching'`, validated IDs (`^[a-zA-Z0-9_\-]+$`), clamped coordinates (`[-90, 90]`, `[-180, 180]`), bounded accuracy (`[-1, 100000]`), bounded ETA (`[0, 7200]`), valid blood group enum, and server timestamps.
     - `list` strictly enforces `isVerifiedOwner(userId) && resource.data.uid == request.auth.uid` to block cross-user enumeration.
     - `update` forbids any mutation once a dispatch reaches `'completed'` or `'cancelled'`, enforces monotonic transitions via `isValidDispatchTransition()`, restricts `affectedKeys()` to lifecycle fields (`status`, `unitCode`, `vehiclePlate`, `etaSeconds`, `completedAt`, `updatedAt`), and keeps all patient, pickup, PIN, and hospital snapshot fields immutable.
     - `delete` is explicitly denied (`allow delete: if false`).

3. **Client Sanitization & Error Redaction (`validation.ts`, `userFriendlyError.ts`)**
   - All user-entered names, phone numbers, emergency contacts, and pickup labels strip ASCII control characters (`[\u0000-\u001F\u007F]`) and enforce field length bounds before hitting Firestore.
   - Replaced raw `FirestoreErrorInfo` JSON string throws in UI alerts (`AuthenticatedProfile.tsx`, `DispatchMapScreen.tsx`, `HomeScreen.tsx`) with `formatUserFriendlyError`, preventing internal UIDs, document paths, and raw Firebase stack context from appearing in user-facing error banners.

4. **Dependency & Static Audit**
   - `bun audit` checked all 442 packages with **0 vulnerabilities** found.
   - `npx eslint firestore.rules` validated all Firestore rules with **0 errors/warnings**, and the updated rules were deployed via `DeployRules` (`crypto-canyon-x3zd3` / `ai-studio-lifelink-230fb07c-0d60-4ac1-ac36-ec235ea46c50`).

---

## PoC Verification

| Verification Check | Scope & Target | Outcome | Evidence |
| --- | --- | --- | --- |
| Firestore Rules Linter | `npx eslint firestore.rules` | **Pass** | Exit code `0`, zero security-rule lint errors |
| Live Rules Deployment | `DeployRules` (`fax` RPC) to `crypto-canyon-x3zd3` | **Pass** | Ruleset compiled and deployed to `ai-studio-lifelink-230fb07c-0d60-4ac1-ac36-ec235ea46c50` |
| Error Redaction PoC | `src/__tests__/validation.test.ts` (`formatUserFriendlyError`) | **Pass** | Asserts structured `FirestoreErrorInfo` JSON containing `secretUid123` and `users/...` never leaks internal UID/path strings into returned UI text |
| Dispatch Lifecycle & Terminal Lock PoC | `src/__tests__/dispatchWorkflow.test.ts` & `securityRulesSpec.test.ts` | **Pass** | Verifies monotonic transitions (`searching -> assigned -> en_route -> arrived -> completed`), terminal lock on `completed`/`cancelled`, coordinate clamping (`[-90, 90]`, `[-180, 180]`), null-hospital fallback, and `firestore.rules` assertions |
| Dependency Security Scan | `bun audit` | **Pass** | `No vulnerabilities found (checked 442 packages)` |
| TypeScript & Production Build | `npm run lint` (`tsc --noEmit`) & `npm run build` (`vite build`) | **Pass** | Both verified clean after all source and test updates |
| Live Authenticated Browser E2E | Interactive Google/Email Auth + Maps UI in browser | **Requires Interactive Browser** | Headless Chromium/Playwright is not installed in the sandbox container; dev server serves HTTP 200 on port 3000 for live user verification |
