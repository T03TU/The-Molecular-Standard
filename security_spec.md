# Security Specification — The Molecular Standard

## 1. Data Invariants
1. **Identity Isolation**: A user's private profile (containing `email`) at `/users/{uid}` is readable and writable strictly by `request.auth.uid == uid`.
2. **Membership Master Gate**: Every subcollection under `/households/{householdId}` (`members`, `tasks`, `rewards`, `transactions`) requires the caller to hold a current member record at `/households/{householdId}/members/{request.auth.uid}`.
3. **Non-Self-Assigned Roles**: A user creating a household may create their own `'admin'` member doc atomically (`ownerId == request.auth.uid`). A user joining an existing household can ONLY create a member doc with `role == 'member'` and a verified active `joinedViaCode` pointing to that exact `householdId`.
4. **Immutable Ledger & Terminal State Locking**: Ledger transactions cannot be deleted. Once a transaction's status leaves `'pending'` (`'approved'`, `'rejected'`, `'cancelled'`), it can never be mutated again.
5. **Treasury Protection**: Only household Admins can create `deposit`, `close`, `vault`, or `rule` transactions, approve/reject pending transactions, or manage tasks, rewards, and member roles.
6. **Temporal & Schema Integrity**: All `createdAt` / `updatedAt` timestamps must match `request.time`, all document IDs match `^[a-zA-Z0-9_\-]+$`, and every string/number enforces strict size and range bounds.

## 2. The "Dirty Dozen" Attack Payloads
1. **Email Spoofing / Unverified Token**: Creating a household with `email_verified: false`. -> DENIED.
2. **Self-Assigned Admin on Join**: Joining an existing household with `{ "role": "admin", "joinedViaCode": "VALID1" }`. -> DENIED.
3. **Shadow Field Injection on Transaction**: Submitting an `earn` claim containing extra ghost field `{ "isVerified": true }`. -> DENIED.
4. **Cross-Tenant Read (IDOR)**: Member of Household A reading `/households/household-b/transactions/tx1`. -> DENIED.
5. **Member Self-Approval**: Member updating their own pending `earn` transaction to `{ "status": "approved" }`. -> DENIED.
6. **Forged Payday Deposit**: Member creating `{ "type": "deposit", "status": "approved", "leftCents": 999999 }`. -> DENIED.
7. **PII Scraping**: Reading `/users/other-uid` to harvest another household member's email. -> DENIED.
8. **Invite Code Enumeration**: Running a `list` query on `/inviteCodes`. -> DENIED.
9. **Terminal State Re-opening**: Updating an `'approved'` transaction back to `'pending'` or changing `amt`. -> DENIED.
10. **Ledger Deletion / Tampering**: Calling `delete` on `/households/{id}/transactions/{txId}`. -> DENIED.
11. **Value Poisoning on ID / Photo**: Submitting `photoData` over 80,000 bytes or a malformed path ID containing spaces/junk. -> DENIED.
12. **Client Timestamp Forgery**: Setting `createdAt` to a past timestamp instead of `serverTimestamp()`. -> DENIED.
