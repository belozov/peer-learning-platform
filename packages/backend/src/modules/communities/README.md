# Authentication and communities

Run `npm run db:migrate` and `npm run dev:backend` from the repository root. The server reads the root `.env`. All routes below use `/api/v1`. Use relative URLs through the Vite proxy so the browser sends the session cookie. Send JSON bodies and use the configured `CORS_ORIGIN` for browser writes.

| Method and path | Request and result |
| --- | --- |
| POST /auth/register | `email`, `password`, `display_name`, `adult: true`. Passwords require at least 8 characters and at most 72 UTF-8 bytes. Creates a learner, sets the session cookie and returns 201 Self. Duplicate email returns 409. |
| POST /auth/login | `email` and `password`. Sets the session cookie and returns 200 Self. Invalid credentials or inactive account returns 401. |
| GET /users/me | Returns 200 Self for a valid session or 401. Use this to restore the account on reload. |
| POST /auth/logout | Revokes the current session, clears the cookie and returns 204. |
| GET /communities | Public `{items: Community[]}`. |
| POST /communities | Admin supplies `title`, `slug`, optional `description`. Returns 201 with those fields and `id`. |
| POST /communities/:id/channels | Any signed-in user supplies the same fields plus `topic_domain`. Returns 201 Channel. The creator becomes a channel administrator and can join separately. |
| GET /channels | Public `{items: Channel[]}`. Optional `q` and `community_id`. Sorted by member count descending, title then ID ascending. |
| GET /channels/:id | Public Channel with viewer-specific `is_member` and `can_moderate` flags. |
| PUT or DELETE /channels/:id/membership | Join or leave idempotently. Returns updated Channel. |
| GET /home | Signed-in viewer gets `{posts, recommendations}`. Only viewers with no subscriptions get the popular catalog. |
| GET /channels/:id/posts | Visitors and members receive `{items: ChannelPost[]}` with published posts, newest first. Signed-in viewers get results filtered for blocks in either direction. |
| POST /channels/:id/posts | A current member submits `post_type`, `body` and optional `external_links`. Returns 201 ChannelPost and creates a pending publication request. |
| GET /channels/:id/post-requests | Members see their own pending and rejected requests. Channel and platform administrators can also see all pending requests for the channel. Returns `{items: PostRequest[]}` with `publication_status` on each item. |
| PUT /channels/:id/post-requests/:postId/approve or /reject | A channel or platform administrator publishes or rejects a pending request. Returns 204 on success or 409 `STATE_CONFLICT` if no eligible pending request matches. |
| PATCH /posts/:id | The author, while a current member, can edit a published post. The API returns 200 ChannelPost and moves the post back to pending approval. |
| DELETE /posts/:id | The author, while a current member, can soft-delete their own post, including a pending or rejected request. Returns 204. |
| PUT /posts/:id/helpful | Member other than author. Returns ChannelPost with updated count. Repeat votes have no effect. |
| PUT /posts/:id/hidden | A channel administrator can hide a visible published post in their channel. A platform administrator can also hide unpublished posts. Returns 204. |

Channel and ChannelPost use the shared DTOs. PostRequest adds `publication_status` (`pending` or `rejected`) to ChannelPost. Images are stored as external links. The web client renders supported direct HTTPS image links inline. Errors follow [stage 0](../../../../../docs/stage0-contracts.md). The catalog search is a literal case-insensitive substring match on title, slug or topic domain. Escape SQL wildcards when implementing it with LIKE.

## Storage and access checks

An empty installation starts with an empty catalog. An authorized database operator can provision the first administrator after verifying the owner of a registered account. In a trusted SQL client connected to the intended database, use the verified account UUID in `UPDATE users SET role = 'admin' WHERE id = '<verified-uuid>' AND account_status = 'active' RETURNING id;`. The administrator can then create a community. The API checks the current role on every request.

The [PostgreSQL store](postgres.ts) locks the account in the same transaction as the membership check and protected action. The public catalog contains channel metadata. The channel discussion and subscribed home feed show published, visible posts and apply bidirectional block filtering for signed-in viewers. The home feed also filters by subscription. Approval and rejection update a pending post only when it still belongs to the requested channel and remains visible to moderators. Run `npm run test:db` for HTTP tests with real sessions, publication approval, concurrent leave/write and moderation/edit checks.
