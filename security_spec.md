# Security Specification — ZapTrack WhatsApp Redirector & Meta Pixel Tracker

## 1. Data Invariants
1. A `publicLinks/{slug}` document can only be created or modified by an authenticated, email-verified owner whose `request.auth.uid` equals `ownerId` (or an admin).
2. A `redirects/{redirectId}` document can only be created for an existing, active `publicLinks/{linkSlug}` document, and its `ownerId` and `destinationPhone` must match the parent `publicLinks` document.
3. No unauthenticated user can read (`get`), list (`list`), update, or delete any document in `redirects` (which contains phone PII) or `users`, nor list `publicLinks`.
4. All string fields enforce bounded `.size()` limits, valid phone digits (`^[0-9]{8,20}$`), valid SHA-256 hex (`^[a-f0-9]{64}$`), and server-enforced timestamps (`request.time`).
5. On `redirects` create, `exportedToMeta` must start as `false`, and updates are restricted exclusively to `exportedToMeta` and `notes` by the owner/admin.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on PublicLink**: `{ ..., isAdmin: true }` -> Rejected by `keys().hasOnly(...)`.
2. **Identity Spoofing on PublicLink Create**: `ownerId: "victim_uid"` while signed in as attacker -> Rejected by `incoming().ownerId == request.auth.uid`.
3. **Unverified Email Write**: Signed in with `email_verified: false` -> Rejected by `isVerified()`.
4. **Blanket List Scraping on Redirects**: Unauthenticated or non-owner `list` query on `/redirects` -> Rejected by `resource.data.ownerId == request.auth.uid`.
5. **PII Read by Non-Owner**: Authenticated user B attempting `get /redirects/{id}` owned by user A -> Rejected by `existing().ownerId == request.auth.uid`.
6. **Orphan Redirect Injection**: Creating `/redirects/{id}` referencing nonexistent `linkSlug: "fake-link"` -> Rejected by `exists(/databases/$(database)/documents/publicLinks/$(incoming().linkSlug))`.
7. **Owner Hijack via Redirect**: Creating `/redirects/{id}` for active link owned by A, with `ownerId: attackerUid` -> Rejected by parent `get(...)` `ownerId` match.
8. **Resource Poisoning via Oversized ID**: `redirectId` of 1,500 chars -> Rejected by `isValidId()`.
9. **Value Poisoning on Phone**: `phoneNumber: "not-a-phone-or-1mb-payload"` -> Rejected by regex `^[0-9]{8,20}$`.
10. **Client Timestamp Forgery**: `createdAt` set to backdated timestamp instead of `request.time` -> Rejected by `incoming().createdAt == request.time`.
11. **Immutable Field Mutation on Redirect Update**: Updating `phoneNumber` or `phoneSha256` on an existing redirect -> Rejected by `affectedKeys().hasOnly(['exportedToMeta', 'notes'])`.
12. **Inactive Link Capture**: Submitting a capture to a deactivated `publicLinks` doc (`isActive: false`) -> Rejected by `get(...).data.isActive == true`.
