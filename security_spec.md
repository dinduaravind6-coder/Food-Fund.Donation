# FoodShare Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. Only one non-bootstrapped user can claim the `/config/adminLock` and `/admins/{uid}` marker atomically; subsequent claimants are denied.
2. Public queries against `/medicalRequests` can ONLY return documents where `status` is `'approved'` or `'funded'`. Pending, docs_required, and rejected requests are strictly restricted to `isAdmin()` or the applicant (`applicantUid == request.auth.uid`).
3. Applicant PII (`phone`, `email`, `address`, `pincode`, document names) is isolated in `/medicalRequests/{requestId}/private/documents` and donor PII (`donorMobile`, `donorEmail`, `pickupAddress`) is isolated in `/foodDonations/{donationId}/private/contact`.
4. All user-created `/medicalRequests` must start with `status == 'pending'`, `raisedAmount == 0`, and `applicantUid == request.auth.uid`.
5. All user-created `/contributions` must reference an existing `approved` medical request, start with `status == 'pending'`, have `amount >= 100`, and match `donorUid == request.auth.uid`.
6. Once a food donation reaches `collected`, non-admin updates are denied (terminal state lock).
7. Once a medical request reaches `funded` or `rejected`, non-admin updates are denied (terminal state lock).
8. Every write validates `createdAt == request.time` (on create) and `updatedAt == request.time` (on create/update), plus strict key allowlists and string `.size()` bounds.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. **Self-Approved Medical Request**: Create `/medicalRequests/req1` with `status: "approved"` as non-admin.
2. **Raised Amount Spoofing**: Create `/medicalRequests/req2` with `raisedAmount: 50000` as applicant.
3. **Second Admin Hijack**: Create `/admins/attackerUid` when `/config/adminLock` already exists.
4. **Shadow Field Injection on Food Donation**: Create `/foodDonations/fd1` with extra field `isFeatured: true`.
5. **Identity Spoofing on Food Donation**: Create `/foodDonations/fd2` with `ownerId: "victimUid"` instead of `request.auth.uid`.
6. **Public Scraping of Pending Medical Requests**: List `/medicalRequests` without filtering to `status in ['approved', 'funded']`.
7. **Unauthorized PII Read (Donor Address)**: Read `/foodDonations/fd1/private/contact` as an unauthenticated user or non-claiming member.
8. **Unauthorized PII Read (Applicant Docs)**: Read `/medicalRequests/req1/private/documents` as a random signed-in user.
9. **Value Poisoning on Claim Action**: Update `/foodDonations/fd1` setting `status: "claimed"` and `claimedByOrg: "<2000-char string>"`.
10. **Fake Verified Contribution**: Create `/contributions/c1` with `status: "verified"` as donor.
11. **Timestamp Forgery**: Create `/foodDonations/fd3` with client-forged `createdAt` instead of `request.time`.
12. **ID Poisoning**: Create `/foodDonations/<invalid$id with spaces>` or ID exceeding 128 characters.

## 3. Red Team Audit Matrix
- **Identity Spoofing**: Closed via `incoming().ownerId == request.auth.uid`, `incoming().applicantUid == request.auth.uid`, `incoming().donorUid == request.auth.uid`, and `email_verified == true`.
- **State Shortcutting**: Closed via initial status checks (`'available'`, `'pending'`) and action-based `affectedKeys().hasOnly(...)` update branches.
- **Resource Poisoning**: Closed via `isValidId()` on single-doc operations and explicit `.size()` bounds on every string field.
- **PII Isolation**: Closed via `/private/contact` and `/private/documents` split subcollections with parent `get()` checks.
