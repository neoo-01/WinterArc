# Gym Log Firestore Security Specification

## 1. Data Invariants
1. Every document under `/users/{uid}/...` belongs strictly to `uid`. No user may read, list, create, update, or delete another user's documents.
2. Unauthenticated users or users without `email_verified == true` are denied all access.
3. Every document carries a `uid` field matching `request.auth.uid`, which is immutable after creation.
4. Date-keyed collections (`workouts`, `foodLogs`, `waterLogs`, `sleep`, `weights`) require document IDs and `date` fields matching `YYYY-MM-DD`.
5. Array fields (`exerciseIds`, `exercises`, `entries`) are strictly bounded in length (`<= 100`) and all strings have explicit `.size()` ceilings to prevent resource exhaustion.
6. Unexpected ("ghost") keys are rejected on both `create` and `update` via `keys().hasOnly(...)` and `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Cross-tenant read**: Authenticated User B tries `get(/users/UserA/profile/main)` -> DENIED.
2. **Cross-tenant list**: Authenticated User B tries `list(/users/UserA/workouts)` -> DENIED.
3. **Cross-tenant write**: Authenticated User B writes to `/users/UserA/weights/2026-11-17` -> DENIED.
4. **UID spoofing on create**: User A creates `/users/UserA/bottles/b1` with `uid: "UserB"` -> DENIED.
5. **Ghost field injection (Shadow Update)**: User A updates `/users/UserA/settings/main` adding `isAdmin: true` -> DENIED.
6. **Immutable UID tamper**: User A updates `/users/UserA/profile/main` changing `uid` -> DENIED.
7. **Unverified email bypass**: Auth token has `email_verified: false` -> DENIED.
8. **Invalid date key poisoning**: User A writes `/users/UserA/workouts/not-a-date` -> DENIED.
9. **1MB string poisoning**: User A sets `notes` to a 5,000-character string in `/users/UserA/exercises/ex1` -> DENIED.
10. **Out-of-range sleep hours**: User A sets `hours: 25` or `hours: -2` in `/users/UserA/sleep/2026-11-17` -> DENIED.
11. **Unbounded array flood**: User A writes `entries` with 150 items in `/users/UserA/waterLogs/2026-11-17` -> DENIED.
12. **Invalid enum goal**: User A writes `goal: "superhuman"` in `/users/UserA/profile/main` -> DENIED.
