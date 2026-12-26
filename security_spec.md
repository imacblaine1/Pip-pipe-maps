# Security Specification — pip pipe maps (Account Sync)

## Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`notes`, `routes`, `bookmarks`, `stats/ev`, `stats/settings`) belongs exclusively to `request.auth.uid == userId`.
2. All writes require `request.auth != null`, `request.auth.token.email_verified == true`, valid document IDs matching `^[a-zA-Z0-9_\-]+$`, strict schema key allowlists, field type/size bounds, and server timestamps (`request.time`).
3. Subcollection writes require the parent `/users/{userId}` document to exist, created during sign-in bootstrap.
4. No public or cross-user reads or lists exist on user data. All `list` queries on `notes`, `routes`, and `bookmarks` additionally check `resource.data.ownerId == request.auth.uid`.
5. No client-assigned roles or privilege fields (`role`, `isAdmin`, `verified`) are allowed on any document.
6. Client code cannot circumvent layer clearance gating via Firestore data; Firestore only stores personal notes, route sketches, bookmarks, preferences, EV counts, and feedback entries.
7. Documents under `/feedback/{feedbackId}` can only be created by verified signed-in users with `ownerId == request.auth.uid` and `status == 'new'`, and read/listed only by the submitter or the verified maintainer account.

## Negative Verification Cases (must all be DENIED)
1. Unauthenticated `get /users/alice` -> DENIED (no auth)
2. Cross-user `get /users/alice/notes/note_1` by `bob` -> DENIED (not owner)
3. Unverified email `create /users/alice/notes/note_1` with `email_verified: false` -> DENIED
4. Mismatched owner `create /users/alice/notes/note_1` with `ownerId: "bob"` -> DENIED
5. Unexpected field `create /users/alice/notes/note_1` containing `isAdmin: true` -> DENIED
6. Oversized ID `create /users/alice/notes/<1500-char-id>` -> DENIED (`isValidId`)
7. Invalid timestamp `create /users/alice/notes/note_1` with `createdAt: "2099-01-01"` -> DENIED (`request.time`)
8. Immutable field update `update /users/alice/notes/note_1` changing `ownerId` or `createdAt` -> DENIED
9. Oversized field value `update /users/alice/notes/note_1` setting `title` to a 500-char string or non-string -> DENIED
10. Invalid category enum `create /users/alice/notes/note_1` with `category: "invalid_custom"` -> DENIED
11. Unbounded route waypoints `create /users/alice/routes/route_1` with 250 waypoints or 1 waypoint -> DENIED
12. Negative/NaN EV counter `update /users/alice/stats/ev` with `totalCount: -5` or `lastDayKey: "bad-date"` -> DENIED

## Expected Test Coverage
- All 12 negative cases fail with `PERMISSION_DENIED` against `firestore.rules`.
- Valid owner-scoped create, read, list (scoped by `ownerId`), update (action-scoped `affectedKeys().hasOnly(...)`), and delete succeed for verified signed-in users.
