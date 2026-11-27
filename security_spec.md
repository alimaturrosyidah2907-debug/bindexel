# PixelBind Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict UID Isolation**: Every user document `/users/{uid}` and every subcollection document (`/journalPages`, `/trackerLogs`, `/habits`, `/savingsGoals`, `/dreams`, `/studyGoals`, `/customRituals`, `/inbox`) can only be read or mutated by the authenticated verified user matching `uid`, or by the verified `OWNER_EMAIL` (`alimaturrosyidah2907@gmail.com`) for administrative support.
2. **Immutable Privilege & Temporal Fields**: Non-owner users cannot create themselves as `role: 'owner'`, `isPremium: true`, `firstTopupUsed: true`, or forge `createdAt` (must equal `request.time`). On updates, `createdAt`, `uid`, `email`, `role`, `isPremium`, `firstTopupUsed`, `leagueTier`, and `blocked` are strictly immutable to non-owners.
3. **Spark Coins Anti-Inflation Guard**: Non-owners cannot arbitrarily mint coins; `sparkCoins` may only decrease (purchases/wagers) or increase by at most `+25` per daily check-in when `lastRewardDate` advances.
4. **Payment Claims Integrity**: A user can only create a `paymentClaims` document with `status == 'pending'`, `uid == request.auth.uid`, and cannot update `status` to `'approved'` or `'rejected'`. Only the verified Owner can approve/reject claims, write to `admin_transactions`, send `inbox` receipts, and mutate `system_config`.
5. **PII-Free Leaderboards**: `leaderboards/{leagueWeekId}` only stores non-PII (`nickname`, `mbtiType`, `streakCount`, `weeklyXP`, `flameTier`) and never contains `email`, `fullName`, or private journal/financial data.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Privilege Escalation on Signup**: `CREATE /users/attacker` with `isPremium: true, role: "owner"` -> `PERMISSION_DENIED`.
2. **Trial Clock Spoofing**: `CREATE /users/attacker` with `createdAt: futureTimestamp` -> `PERMISSION_DENIED`.
3. **Self-Upgrade Premium**: `UPDATE /users/attacker` setting `isPremium: true` -> `PERMISSION_DENIED`.
4. **Unlimited Coin Minting**: `UPDATE /users/attacker` setting `sparkCoins: 999999` -> `PERMISSION_DENIED`.
5. **Shadow Ghost Field**: `UPDATE /users/attacker` adding `{ isVerifiedAdmin: true }` -> `PERMISSION_DENIED`.
6. **Cross-User Journal Read**: `GET /users/victim/journalPages/p1` by `attacker` -> `PERMISSION_DENIED`.
7. **Unverified Email Spoof**: Request with `token.email == 'alimaturrosyidah2907@gmail.com'` and `token.email_verified == false` -> `PERMISSION_DENIED`.
8. **Self-Approve Payment Claim**: `CREATE /paymentClaims/c1` with `status: "approved"` -> `PERMISSION_DENIED`.
9. **Terminal Claim Mutation**: `UPDATE /paymentClaims/c1` changing `status` from `"pending"` to `"approved"` as non-owner -> `PERMISSION_DENIED`.
10. **Unauthorized System Config Tamper**: `UPDATE /system_config/app` setting `whatsappAdmin: "attacker"` -> `PERMISSION_DENIED`.
11. **Oversized ID Poisoning**: `CREATE /users/u1/habits/` + `'a'.repeat(300)` -> `PERMISSION_DENIED`.
12. **Blanket User List Scraping**: `LIST /users` by non-owner -> `PERMISSION_DENIED`.
