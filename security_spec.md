# Hikmah AI Security Specification

## 1. Data Invariants
1. A user profile (`/users/{userId}`) can only be read, created, or updated by the authenticated, email-verified user whose `request.auth.uid == userId`. No listing or cross-user reads are permitted.
2. A conversation (`/conversations/{conversationId}`) belongs exclusively to its `ownerId`, which must equal `request.auth.uid` on creation and remain immutable on update.
3. Every chat message (`/conversations/{conversationId}/messages/{messageId}`) must belong to an existing parent conversation owned by `request.auth.uid`, with `ownerId == request.auth.uid` and `conversationId == {conversationId}`.
4. Shared snapshots (`/sharedSnapshots/{shareId}`) contain no PII, cannot be listed (`allow list: if false`), can be read by link ID (`get`), and can only be created or deleted by their verified owner.
5. All timestamps (`createdAt`, `updatedAt`) must match `request.time`. All document IDs match `^[a-zA-Z0-9_\-]+$` and stay `<= 128` characters.

## 2. Adversarial "Dirty Dozen" Payloads
1. Unauthenticated read of `/users/userA`. (DENIED)
2. Unverified email (`email_verified: false`) attempting to create `/conversations/c1`. (DENIED)
3. User A creating `/users/userB` with `uid: "userB"`. (DENIED)
4. User A reading `/users/userB` to harvest email PII. (DENIED)
5. User A listing `/conversations` without scoping `where('ownerId', '==', uid)`. (DENIED)
6. User A creating a conversation with `ownerId: "userB"`. (DENIED)
7. Shadow update injecting `isAdmin: true` into `/users/userA`. (DENIED)
8. Oversized ID poisoning (`conversationId` > 128 chars or containing spaces/symbols). (DENIED)
9. Message creation inside User B's conversation (`/conversations/convB/messages/m1`). (DENIED)
10. Message update tampering with immutable `ownerId`, `conversationId`, or `createdAt`. (DENIED)
11. Listing `/sharedSnapshots` to scrape shared answers. (DENIED)
12. Value poisoning with `content` > 30,000 chars or `attachmentNames` array > 5 items. (DENIED)
