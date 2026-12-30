# Stage 0 integration agreement

This is a target contract. The current HTTP health check and WebSocket greeting remain unchanged.
Import types and validators from `@plp/shared` ([schemas](../packages/shared/src/contracts/index.ts), [examples](../packages/shared/tests/contracts/discovery.test.ts)).
Build shared first. A registers routes under `/api/v1` and owns auth, users, preferences and availability.
B owns communities, channels, posts, listings, responses and sessions. D supplies pure ranking functions.
C maps DTOs to views. Demo slugs, post titles and exchange copy are presentation fixtures pending product decisions.

## Read path

The authenticated actor comes from the server session. Use UUIDs, UTC ISO timestamps with milliseconds and Z, IANA profile zones, minutes for planned duration and seconds for attendance.
In this example UUIDs share the prefix `00000000-0000-4000-8000-00000000000`. Suffixes 1–6 denote viewer, author, Flutter, community, listing and outsider respectively.
Viewer 1 has level 2, the same goal and tags, speaks Russian and is available for the entire slot. Neither party is blocked or booked. Evaluate on 2027-01-02.

`GET /api/v1/channels/00000000-0000-4000-8000-000000000003/listings?sort=compatibility`

HTTP 200 for viewer 1

```json
{
  "items": [{
    "listing": {
      "id": "00000000-0000-4000-8000-000000000005",
      "channel_id": "00000000-0000-4000-8000-000000000003",
      "author_id": "00000000-0000-4000-8000-000000000002",
      "topic_tags": ["bloc", "flutter"], "goal_category": "completing_project",
      "goal_details": "Sign-in flow", "author_level": 3, "language": "ru",
      "scheduled_start_time": "2027-01-15T14:00:00.000Z", "duration_minutes": 45,
      "status": "open", "created_at": "2027-01-01T12:00:00.000Z"
    },
    "author": {
      "id": "00000000-0000-4000-8000-000000000002",
      "display_name": "Daniyar", "timezone": "Asia/Almaty", "bio": null, "avatar_url": null
    },
    "compatibility": {"topics": "identical", "goal": "shared", "level": "adjacent"},
    "recommended": true,
    "response_status": null, "can_respond": true
  }],
  "sort": "compatibility", "next_cursor": null
}
```

HTTP 403 for viewer 6

```json
{"error":{"code":"FORBIDDEN"}}
```

Public user fields are limited to the author projection above. Email, role, partner visibility, preferences and availability belong to the account owner. Never serialize password hashes. Expose only the viewer's response status in discovery. Only the respondent and authorized listing owner may read private notes.

Recheck membership on every read and write, including profile and home links. Apply [eligibility before ranking](compatibility-rules.md). Both orders use identical eligible IDs. Keep scores and numeric factors internal. Set `recommended` only for the first result in the complete compatibility order, before pagination. With missing scoring inputs, return chronological order and `compatibility: null` on unscored rows. Missing language or availability prevents strict matching. Pass opaque next_cursor as cursor for the same viewer, channel, filters and order until null.

Use channel.topic_domain to select preference.topic and compare canonical tag IDs. Only for the two study fixtures translate exam_prep → preparing_assessment, concept_mastery → understanding_concept, code_review → completing_project (project PR), assignment_help → practicing_exercises. Review other contexts separately.

## Writes and recovery

Channel and profile call the same `POST /api/v1/listings/:id/responses` with notes. Derive identity and state on the server. Recheck all conditions even if can_respond was true.
Use 400 for INVALID_INPUT, INVALID_LISTING and CANNOT_RESPOND_TO_OWN_LISTING, 401 for UNAUTHENTICATED, 403 for FORBIDDEN, 404 for NOT_FOUND and 409 for NOT_ELIGIBLE, SCHEDULE_CONFLICT, STATE_CONFLICT and OUTCOME_VERSION_CONFLICT. Never disclose another person's conflict details.

A supplies transactions and [lock order](architecture.md). B reloads both accounts, membership, blocks, language, interval coverage and conflicts under lock before accepting one pending response, declining pending alternatives and scheduling one session atomically. Notify after commit.
For A1/B integration persist each participant's last confirmed presence and accounted seconds plus the session end and outcome version. On recovery reload the snapshot, reconcile expired intervals against server time, then resume authenticated connections. Proposed WS commands join, heartbeat, send and leave yield snapshot, message and ended events after authorization. Block and timeout use B's shared finalizer inside the transaction. See [lifecycle](session-lifecycle.md) for timing rules.

## Baseline

Before changes, type checking, two package tests, 18 prototype checks and production build passed on d3fec69.
