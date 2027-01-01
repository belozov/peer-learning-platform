# PLP-35 · Domain decisions for FR-03–09

The [HTTP router](router.ts) runs the policies inside PostgreSQL transactions. All routes below use the current session under `/api/v1`. Times use UTC ISO strings with milliseconds. Run `npm run test:db` for the concurrent HTTP and rollback checks.

| Route | Contract |
|---|---|
| GET / PUT `/users/me/learning` | Read or atomically replace `{preferences, availability}` using the shared schemas. Match preference topic to channel topic_domain. |
| POST `/channels/:channelId/listings` | Supply topic_tags, goal_category, optional goal_details, author_level, language, scheduled_start_time and duration_minutes. Returns 201. |
| GET `/channels/:channelId/listings` | Strict discovery with sort=compatibility or chronological and optional cursor. Pass next_cursor unchanged for the same query. Up to 30 cards per page. |
| PUT / DELETE `/listings/:listingId` | Replace an unanswered listing with the complete draft or cancel an open listing and decline pending applications. |
| GET / POST `/listings/:listingId/responses` | Author reads private candidates. Eligible learner submits optional notes (up to 5000 characters). Reapplying returns 201 with the original ID. |
| DELETE `/listings/:listingId/responses/:responseId` | Withdraw one's pending response. Repeated withdrawal returns its saved state. |
| POST `/listings/:listingId/responses/:responseId/accept` | Author selects a respondent. Returns 201 with the scheduled session. On 409 refresh the listing and candidate list. |
| GET `/users/me/listings`, `/users/me/responses`, `/users/me/sessions` | Each returns the viewer's own records as `{items}`. Listings and applications require current membership. |

## Handler matrix

| Handler group | Allowed actor and conditions | Decision or write |
|---|---|---|
| FR-03 catalog / create community | Catalog is public. Only administrators create communities. | `mayCreateCommunity` |
| FR-03 create channel / join / leave | Authenticated user. Channel creation requires an existing community. Membership changes concern the current user. | `mayCreateChannel`, `membershipChange`. Lock the user, then insert or delete membership once. |
| FR-04–05 posts and home | Current member of the originating channel. Recheck for every subscription. Moderation has its own admin-only path. | `mayAccessChannelContent`, `mayActOnPost`. Enforce category and content validation, soft deletion and unique acknowledgement in storage. Only the author edits their post. Self-acknowledgement is forbidden. |
| FR-06 publish / edit / cancel | Member may publish. Current member who owns the listing may manage it. | `createListing` validates time, tags, duration and collisions after schema validation. `changeListing` gates edits and cancellation. Validate proposed edits as new drafts. Count **all** historical responses for the core-field lock. |
| FR-07 listing discovery | Member only. Filter blocked pairs in both directions. | Apply `eligibilityDenial` to the strict feed before ranking. Omit denied candidates without revealing the reason. Use the same eligible IDs in both orders. A profile link cannot bypass membership. |
| FR-08 submit / withdraw | Respondent only. No self-response. Prior withdrawal can be reversed if still eligible. | `submitResponse` returns a new pending insert or a specific row ID to reuse. `withdrawResponse` is idempotent for withdrawn rows. Never reactivate accepted or declined rows. |
| FR-08 review candidates | Channel member who owns this listing. | `managesListing` gates private responses. Suppress blocked contacts before returning previews. |
| FR-09 accept | Listing author only. Derive respondent from the selected response under lock. | `planAcceptance` returns IDs of the winner and pending alternatives, plus session identity. Copy interval from the locked listing. |

## Integration handoff to A

- Resolve the authenticated account and scope membership to the listing's actual channel. Use authoritative values for listing ID, author, status, start, duration, language, topic IDs, goal and level snapshot. Load response ID, listing ID, respondent ID and status. Keep free-text notes out of the eligibility calculation.
- Follow [the lock protocol](../../../../../docs/architecture.md) in a single transaction. Lock both users in ascending UUID order, then listing, responses, sessions and outcomes as needed. Re-read after locking. A complete set of listing responses and eligibility facts for the selected respondent are inputs to the acceptance decision.
- The caller checks both accounts, membership, both block directions, language, full respondent availability and overlaps for both participants on the half-open interval. The listing expresses the author's availability. Apply all acceptance updates together or roll back. Preserve permanent unique keys for membership, response pair and session listing ID. Perform notifications after commit.
- Unit tests verify decisions for a fixed snapshot. Real transaction races C-01–04 and simultaneous attempts on a single listing require separate PostgreSQL connections in B3/D3.
