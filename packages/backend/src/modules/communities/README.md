# B1 · Community router

Mount `createCommunityRouter(store, resolveActor)` under `/api/v1` after JSON parsing and session resolution. The resolver returns a trusted `{ id, role }` or `null` for a visitor. The application handles malformed JSON and unexpected errors centrally. B1 runs in HTTP tests only.

| Method and path | Request and result |
| --- | --- |
| GET /communities | Public `{items: Community[]}`. |
| POST /communities | Admin supplies `title`, `slug`, optional `description`. Returns 201 with those fields and `id`. |
| POST /communities/:id/channels | Any signed-in user supplies the same fields plus `topic_domain`. Returns 201 Channel. Joining is separate. |
| GET /channels | Public `{items: Channel[]}`. Optional `q` and `community_id`. Sorted by member count descending, title then ID ascending. |
| GET /channels/:id | Public Channel with viewer-specific membership. |
| PUT or DELETE /channels/:id/membership | Join or leave idempotently. Returns updated Channel. |
| GET /home | Signed-in viewer gets `{posts, recommendations}`. Only viewers with no subscriptions get the popular catalog. |
| GET or POST /channels/:id/posts | Members get `{items: ChannelPost[]}` newest first or submit `post_type`, `body` and optional `external_links` for a 201 ChannelPost. |
| PATCH or DELETE /posts/:id | Current member and author only. Edit a nonempty subset of publication fields for the updated ChannelPost or soft-delete for 204. |
| PUT /posts/:id/helpful | Member other than author. Returns ChannelPost with updated count. Repeat votes have no effect. |
| PUT /posts/:id/hidden | Admin moderation, 204. |

Channel and ChannelPost use the shared DTOs. Errors follow [stage 0](../../../../../docs/stage0-contracts.md). The catalog search is a literal case-insensitive substring match on title, slug or topic domain. Escape SQL wildcards when implementing it with LIKE.

## B2 storage

Implement [CommunityStore](store.ts). Run each callback in one transaction, resolving only after commit. Protect membership reads and changes with the same user lock. Scope author IDs, acknowledgements and membership flags to the server viewer. Return only public projections, filter deleted and hidden records, and check current membership in feed queries. Keep the unique title, slug, membership and vote constraints in PostgreSQL. Test concurrent leave/write and moderation/edit sequences against real connections. The [memory fixture](../../../tests/modules/communities/memory.ts) only exercises sequential requests.
