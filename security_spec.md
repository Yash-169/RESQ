# RESQ Security Specification (Phase 0)

## 1. Data Invariants
- Every private profile document at `/users/{userId}/private/profile` belongs strictly to the authenticated, email-verified user whose `request.auth.uid == userId`.
- Every dispatch record at `/users/{userId}/dispatches/{dispatchId}` belongs strictly to the authenticated, email-verified user whose `request.auth.uid == userId` and `data.uid == userId` and `data.id == dispatchId`.
- `uid`, `id`, `tier`, `dispatchPin`, `pickupLat`, `pickupLng`, `patientName`, `patientPhone`, `bloodGroup`, `emergencyContact`, and `createdAt` are immutable after dispatch creation.
- Dispatch lifecycle transitions lock permanently once `status` reaches `'completed'` or `'cancelled'`.
- `createdAt` and `updatedAt` must equal `request.time` on creation and `updatedAt == request.time` on update.
- No unauthenticated reads, no cross-user reads/writes, no deletes, and no extra shadow fields are permitted.

## 2. Dirty Dozen Adversarial Payloads
1. Unauthenticated `get` on `/users/u1/private/profile` -> `PERMISSION_DENIED`
2. Cross-user `get` by `u2` on `/users/u1/private/profile` -> `PERMISSION_DENIED`
3. Unverified email (`email_verified: false`) `create` on profile or dispatch -> `PERMISSION_DENIED`
4. Spoofed `uid` (`uid: "u2"` when `auth.uid == "u1"`) on profile or dispatch -> `PERMISSION_DENIED`
5. Shadow ghost field (`isAdmin: true`) on `create` -> `PERMISSION_DENIED`
6. Invalid `docId` (`/users/u1/private/other`) or oversized `dispatchId` (> 128 chars) -> `PERMISSION_DENIED`
7. Oversized `fullName` or `pickupLabel` (> max chars) -> `PERMISSION_DENIED`
8. Invalid `phoneNumber` (`"abc-123"`) or out-of-range coordinates (`pickupLat: 150`) -> `PERMISSION_DENIED`
9. Invalid `profileMode` (`"superadmin"`) or invalid dispatch `status` (`"hacked"`) -> `PERMISSION_DENIED`
10. Client-forged `createdAt` timestamp != `request.time` -> `PERMISSION_DENIED`
11. Mutating immutable dispatch fields (`pickupLat`, `dispatchPin`, `createdAt`) or modifying a `'completed'`/`'cancelled'` dispatch -> `PERMISSION_DENIED`
12. Cross-user `list` query by `u2` on `/users/u1/dispatches` or any `list` on `/users/u1/private` -> `PERMISSION_DENIED`
