# Security Specification — Bemo Rewards

## 1. Data Invariants
1. **Owner-Isolated Wallet & PII**: `/users/{userId}` contains `email` and balance fields (`coins`, `tickets`). Only the authenticated verified owner (`request.auth.uid == userId`) can read or mutate their profile.
2. **Public Leaderboard PII Isolation**: `/leaderboard/{entryId}` contains only `uid`, `displayName`, `coins`, `vipLevel`, `referralsCount`, and `updatedAt` — zero emails, addresses, or private tokens.
3. **Subcollection Master Gate**: `/users/{userId}/transactions/{transactionId}` and `/users/{userId}/redemptions/{redemptionId}` verify the parent user document exists and `request.auth.uid == userId`.
4. **Immutable Creation Fields & Server Timestamps**: `uid` and `createdAt` cannot be forged or modified after creation; `createdAt` and `updatedAt` must equal `request.time`.
5. **Bounded Arrays & Strings**: `completedTasks` is strictly bounded (`size() <= 30`) and every string has explicit length limits matching `firebase-blueprint.json`.
6. **Referral Code Integrity**: `/referralCodes/{codeId}` forbids collection `list` scraping, allowing only single-document `get` by signed-in verified users and creation strictly by the owning UID.
7. **Terminal Redemption & Non-Double-Refund Locking**: Redemptions start with `status == 'processing'` and `refunded == false`. Only admins can transition to `'completed'` or `'failed'`. Once `refunded == true` or `status in ['failed', 'rejected']`, no further transition or second refund is permitted.
8. **Idempotent Deductions & 1-to-1 Disputes**: Redemption document IDs bind to `${uid}_${idempotencyKey}` and dispute IDs bind 1-to-1 to `redemptionId`, blocking duplicate debits or duplicate complaints on network retry.
9. **Immutable Audit Trail**: `/redemptions/{redemptionId}/auditLogs/{auditId}` is strictly append-only (`allow update, delete: if false`) and forbids non-admins from recording administrative completion or refund events.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read of `/users/user123`.
2. Authenticated user `userB` attempting `get` on `/users/userA` (PII leak).
3. User creating `/users/userA` with `uid: "userB"` (identity spoofing).
4. User creating `/users/userA` with an unverified email token (`email_verified: false`).
5. User injecting a shadow field (`isAdmin: true`) into `/users/userA`.
6. User updating `/users/userA` with a forged `createdAt` timestamp or client-supplied `updatedAt != request.time`.
7. User updating `/users/userA` with `coins: -500` or `adsWatchedToday: 999`.
8. User injecting an oversized 500-char `displayName` or 40-item `completedTasks` array.
9. User attempting `list` on `/referralCodes` to scrape all invite codes.
10. User creating `/referralCodes/FAKE123` with `ownerUid` belonging to another user.
11. User updating `/redemptions/r1` directly to mark `status: 'failed'` or `refunded: true` (or admin attempting a second refund on an already-refunded record).
12. User creating a dispute `/disputes/r1` for another user's redemption, creating a duplicate dispute, or updating a dispute to resolve/refund it themselves.
