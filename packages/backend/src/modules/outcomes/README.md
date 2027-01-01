# Stage B5 · Session Outcomes, Partner Reviews & Reputation (FR-12, FR-13, FR-19, DEC-009)

All routes below are mounted under `/api/v1` and use the existing HttpOnly `plp_session` cookie.
All timestamps are UTC ISO-8601 strings with millisecond precision (`YYYY-MM-DDTHH:mm:ss.sssZ`).
Shared Zod schemas and TypeScript types are exported from `@plp/shared`.

## HTTP API contract

| Route | Auth & Access | Request body | Success response | Error codes |
|---|---|---|---|---|
| `GET /sessions/:sessionId/outcome` | Session participant (`user_a_id` or `user_b_id`). Readable even if pair is blocked. | — | `200` `OutcomeState` | `400 INVALID_INPUT`, `401 UNAUTHENTICATED`, `403 FORBIDDEN`, `404 NOT_FOUND` |
| `POST /sessions/:sessionId/outcome` | Session participant, `status = 'ended'`, pair not blocked. | `CreateOutcomeInput`: `{ topics_covered: string[], outcome_notes?: string \| null }` | `201` `SessionOutcome` (`version: 1`, creator approved) | `400 INVALID_INPUT`, `401`, `403 FORBIDDEN`, `404 NOT_FOUND`, `409 STATE_CONFLICT` (not ended), `409 OUTCOME_VERSION_CONFLICT` (already exists) |
| `PUT /sessions/:sessionId/outcome` | Session participant, `status = 'ended'`, pair not blocked. | `EditOutcomeInput`: `{ expected_version: number, topics_covered: string[], outcome_notes?: string \| null }` | `200` `SessionOutcome` (`version + 1`, editor approved, partner approval reset to `null`) | `400 INVALID_INPUT`, `401`, `403 FORBIDDEN`, `404 NOT_FOUND` (session or outcome missing), `409 STATE_CONFLICT`, `409 OUTCOME_VERSION_CONFLICT` |
| `POST /sessions/:sessionId/outcome/confirm` | Session participant, `status = 'ended'`, pair not blocked. | `ConfirmOutcomeInput`: `{ expected_version: number }` | `200` `SessionOutcome` (`is_confirmed` derived from both approvals matching `version`) | `400 INVALID_INPUT`, `401`, `403 FORBIDDEN`, `404 NOT_FOUND`, `409 STATE_CONFLICT`, `409 OUTCOME_VERSION_CONFLICT` |
| `GET /sessions/:sessionId/reviews` | Session participant only. | — | `200` `SessionReviews` (`eligible`, `counted_duration_seconds`, `min_duration_seconds: 300`, `my_review`, `partner_review`, `can_submit`) | `400 INVALID_INPUT`, `401`, `403 FORBIDDEN`, `404 NOT_FOUND` |
| `POST /sessions/:sessionId/reviews` | Session participant, `status = 'ended'`, `counted_duration_seconds >= 300`. Allowed even after blocking (FR-16). Does not require outcome confirmation. | `CreateReviewInput`: `{ rating: 1..5, review_text?: string \| null }` | `201` `PeerReview` (server derives `reviewer_id` and `recipient_id`) | `400 INVALID_INPUT`, `401`, `403 FORBIDDEN`, `404 NOT_FOUND`, `409 STATE_CONFLICT` (not ended or duplicate), `409 NOT_ELIGIBLE` (`< 300s`) |
| `GET /users/me/reputation` | Authenticated active user. | — | `200` `UserReputation`: `{ user: PublicUser, reputation: Reputation }` | `401 UNAUTHENTICATED` |
| `GET /users/:userId/reputation` | Public (`Visitor` and authenticated users). `403` for authenticated blocked pair (except `admin`); `404` for missing/deleted/inactive targets. | — | `200` `UserReputation`: `{ user: PublicUser, reputation: Reputation }` | `400 INVALID_INPUT`, `403 FORBIDDEN`, `404 NOT_FOUND` |

## Payload shapes (`@plp/shared`)

- **`SessionOutcome`**: `{ id, session_id, version, last_editor_id, approved_version_a, approved_version_b, is_confirmed, viewer_approved, partner_approved, topics_covered, outcome_notes, created_at, updated_at }`
  - `topics_covered`: 1..20 trimmed unique non-empty strings (max 64 chars each).
  - `outcome_notes`: trimmed string up to 5,000 chars (blank string normalized to `null`).
  - `is_confirmed`: derived (`approved_version_a === version && approved_version_b === version`).
- **`OutcomeState`**: `{ session_id, session_status, outcome: SessionOutcome | null, can_edit, can_confirm, blocked }`
- **`PeerReview`**: `{ id, session_id, reviewer_id, recipient_id, rating, review_text, created_at }`
  - `rating`: integer 1..5; `review_text`: up to 2,000 chars (blank normalized to `null`).
- **`SessionReviews`**: `{ session_id, eligible, counted_duration_seconds, min_duration_seconds, my_review, partner_review, can_submit }`
- **`Reputation`**: `{ eligible_completed_sessions, total_accounted_seconds, average_rating, rating_count, confirmed_outcomes_count, helpful_acknowledgements_count }`
  - Excludes non-ended sessions, sessions `< 300` accounted seconds, unconfirmed outcomes, and hidden/deleted posts.
  - Caps rating aggregation at 1 review per `(reviewer_id, recipient_id, UTC day)` (`average_rating: null` when `rating_count === 0`).
  - `UserReputation.user` is strictly `PublicUser` (`id, display_name, avatar_url, bio, timezone`) — never exposes `email`, `password_hash`, `role`, `privacy_show_partners`, or past partner lists.

## Concurrency & frontend retry notes

- Outcome writes and review submissions acquire row locks in [architecture §4.1](../../../../../docs/architecture.md) order: `users` (ascending UUID) → `study_sessions` → `session_outcomes`.
- On `409 OUTCOME_VERSION_CONFLICT`, the client must re-fetch `GET /sessions/:sessionId/outcome` and present the latest `version` before retrying an edit or confirmation.
- Duplicate review protection is enforced at PostgreSQL level by `UNIQUE (session_id, reviewer_id)` (SQLSTATE `23505` → HTTP `409 STATE_CONFLICT`).
- Run `npm run test:db` for PostgreSQL concurrency, 299/300s boundary, access control, and FR-19 aggregation tests.
