# Personal Data Privacy Policy & Data Lifecycle Specification

**Project Title:** Development of a Compatibility-Based Peer Learning Platform (Peerly)  
**Scope:** Working-V1 Platform & Empirical Research Studies (Adults Aged 18+)  
**Status:** Design Specification (Proposed retention periods pending final legal review prior to public deployment)

---

## 1. Purpose and Scope

This document defines the personal data lifecycle, retention rules, deletion/anonymization mechanics, and user rights for the **Compatibility-Based Peer Learning Platform (Peerly)**.

- **Target Population (V1)**: University students and independent adult learners **aged 18 and above**. Secondary school students (minors under 18) are excluded from V1 and deferred to Future Work requiring separate ethical approval and parental-consent procedures.
- **Systems Covered**: Working-V1 web application (`@plp/frontend`, `@plp/backend`, PostgreSQL 16), synchronous WebSocket chat, and project user-research datasets.
- **Prototype Clarification**: The client-side demonstration prototype (`prototype/`) uses fictional in-memory seed personas only and does not collect or store real personal data.

---

## 2. Personal Data Inventory

Personal data categories map directly to the relational schema specified in [`docs/data-model.md`](data-model.md):

| Data Category | Tables / Storage | Examples of Fields | Visibility / Sensitivity |
| :--- | :--- | :--- | :--- |
| **Account & Identity** | `users` | `email`, `password_hash`, `display_name`, `avatar_url`, `bio`, `timezone`, `role`, `account_status` | Email & allowance private; `password_hash` **never serialized** (NFR-07) |
| **Learning Preferences** | `learning_preferences` | `topic`, `topic_tags`, `knowledge_level`, `goal_category`, `spoken_languages` | Visible to authenticated peers for matching |
| **Schedule Availability** | `availability_slots` | `starts_at`, `ends_at` (UTC dated intervals) | Owner + match evaluation only |
| **Community & Listings** | `channel_memberships`, `posts`, `study_listings`, `listing_responses` | Discussion text, links, topic tags, listing times, response notes | Channel-gated; listings hidden from blocked peers |
| **Synchronous Chat** | `session_messages` | `message_body`, `sender_id`, `server_timestamp` | Strictly restricted to session pair (admin only via active report) |
| **Participation & Accounting** | `study_sessions`, `usage_ledgers` | `actual_start_time`, `ended_at`, `counted_duration_seconds`, `utc_date` | Private history to owner; aggregated counts on profile |
| **Outcomes & Reviews** | `session_outcomes`, `peer_reviews` | `topics_covered`, `outcome_notes`, `rating`, `review_text` | Outcomes shared by pair; eligible reviews public |
| **Social & Safety** | `friendships`, `user_blocks`, `moderation_reports` | Friend status, block pairs, report categories & narratives | Blocks private; reports visible only to moderators |
| **Technical Logs** | Server / reverse-proxy logs *(Working-V1)* | Request timestamp, HTTP status, error traces, truncated/redacted IP | Internal operations only; no message bodies or passwords |
| **Research Data** | Offline / isolated research files (`research/`) | Anonymized interview notes (`P-01`..`P-08`), study telemetry (`T_select`, `V_select`, SUS) | Separated from identity & consent sheets |

---

## 3. Data Collection Principles

1. **Data Minimization**: Collect only attributes strictly necessary for authentication, explainable compatibility matching (`T`, `G`, `L`), eligibility gating (language, availability, blocks), session accounting, and safety moderation.
2. **Purpose Limitation**: Data collected for partner discovery and session coordination is not repurposed for advertising, third-party tracking, or commercial profiling.
3. **No Black-Box Psychometrics**: The platform does not infer personality traits, sensitive health/biometric data, or opaque engagement scores.
4. **Privacy by Default**: Previous partner lists (`privacy_show_partners`) default to `FALSE`; study histories and session chats are strictly private to participants.
5. **Security Hygiene**: Passwords use bcrypt (cost ≥ 12) or argon2id; credentials and secrets are excluded from source control; access is enforced via hybrid RBAC/ReBAC ([`docs/access-matrix.md`](access-matrix.md)).

---

## 4. Data Processing Purposes

| Purpose | Data Used | Legal / Consent Basis (Proposed) |
| :--- | :--- | :--- |
| Account creation, login, and age-eligibility (18+) | `email`, `password_hash`, `display_name`, 18+ attestation | Service contract / user request |
| Compatibility ranking & eligibility filtering | `learning_preferences`, `availability_slots`, `study_listings`, `user_blocks` | Core service functionality |
| Synchronous session coordination & chat | `study_sessions`, `session_messages` | Core service functionality |
| Daily allowance enforcement (180 min/day) | `usage_ledgers`, `study_sessions` | Platform rule & fair-use integrity |
| Trust, safety, and misuse moderation | `user_blocks`, `moderation_reports`, scoped chat evidence | Legitimate safety interest |
| Empirical thesis evaluation & interviews | Coded responses (`P-xx`), task metrics, SUS | Explicit voluntary informed consent |

---

## 5. Data Retention Policy (Proposed Design Schedule)

> *Note: Retention windows below are **project design proposals**. They must be justified and verified against applicable Kazakhstan personal data law and institutional research rules before production deployment.*

| Data Category | Proposed Retention Period | Expiry Action |
| :--- | :--- | :--- |
| **Active User Profile** | While account remains active | Anonymized upon account deletion request |
| **Session Chat Messages (`session_messages`)** | **90 days** after session end *(unless frozen by an open `moderation_reports` record)* | Hard delete via retention worker |
| **Inactive Accounts** | **12 months** since last authenticated activity | Advance notice email, then deactivation/anonymization workflow |
| **Study Session History & Usage Ledgers** | **12 months** after session end | Anonymization of personal link or scheduled deletion (aggregate non-personal stats retained if needed) |
| **Technical & Error Logs** | **30 days** | Automatic rotation and deletion |
| **Moderation Reports** | **12 months** after resolution (`dismissed` / `actioned`) | Delete narrative evidence; retain minimal audit metadata if required |
| **Research Data (Interviews & Evaluation)** | Until completion and grading/archiving deadline of the approved diploma study | Secure deletion of raw notes; retain only aggregated anonymized findings |

---

## 6. Account Deletion Workflow

Deleting a user account must respect **both privacy rights and relational integrity** so that a counterparty's valid history, usage ledger accuracy, and moderation audit records are not corrupted.

When an authenticated user triggers account deletion (`DELETE /api/v1/users/me` — planned in Working-V1 `packages/backend/src/modules/privacy/`):

1. **Pre-Checks & Active Session Guard**: Any `scheduled` future session is cancelled (`0` seconds charged); any `active` session is terminated cleanly and finalized once.
2. **Authentication & Personal Field Erasure**:
   - Invalidate active JWTs / sessions.
   - Replace `users.email` with an unroutable placeholder (e.g., `deleted_<uuid>@deleted.invalid`).
   - Replace `users.password_hash` with a random unusable token.
   - Clear `bio`, `avatar_url`, and set `display_name = 'Deleted User'`, `account_status = 'deleted'`, `deleted_at = NOW()`.
   - Set `privacy_show_partners = FALSE`.
3. **Personal Auxiliary Data Deletion**:
   - Hard-delete rows in `learning_preferences`, `availability_slots`, `channel_memberships`, `friendships`, and pending `listing_responses`.
   - Cancel any `open` `study_listings` authored by the user.
4. **Counterparty Record Preservation (Tombstone Reference)**:
   - Keep `study_sessions`, `usage_ledgers`, `session_outcomes`, and `peer_reviews` referencing the anonymized `users.id` tombstone so the **other participant's** session count, accounted duration, and review integrity remain intact.
   - Remove the deleted user's identifiable `display_name` from public views (rendered as `"Deleted User"`).
5. **Active Moderation Hold**: If an unresolved `moderation_reports` entry exists against the account, minimal evidence remains locked under legal/safety hold until resolution, then purged per §5.

---

## 7. Data Anonymization

The platform distinguishes between:
- **Pseudonymization** (internal UUIDs, research codes `P-01`..`P-08` while a mapping key exists during an active study).
- **Irreversible Anonymization** (removal of direct identifiers `email`, `display_name`, `avatar_url`, `bio`, IP addresses, and destruction of any mapping key linking codes back to real identities).

Deleted accounts and published research summaries use **irreversible anonymization** so records cannot be re-identified under normal operating assumptions.

---

## 8. User Rights

In Working-V1, adult users are supported with the following privacy controls:

- **Right of Access & Transparency**: View own profile, preferences, private study history (`GET /api/v1/users/me/sessions`), and remaining daily allowance.
- **Right to Rectification**: Edit profile fields, learning preferences, availability slots, and timezone (`PUT /api/v1/users/me`).
- **Right to Data Export (Portability)**: Planned JSON export of own profile, preferences, session metadata, and authored outcomes (`GET /api/v1/users/me/export`).
- **Right to Erasure (Deletion)**: Request self-service account deletion and anonymization per §6.
- **Right to Control Visibility**: Toggle `privacy_show_partners` (default: `FALSE`) and block abusive peers (`user_blocks`).
- **Right to Withdraw from Research**: Research participants may stop or withdraw their interview/experiment data at any time prior to final anonymization and publication without penalty.

---

## 9. Research Data Protection

All empirical studies (6–8 discovery interviews in [`docs/user-research.md`](user-research.md); 10–20 adult participants in [`docs/evaluation-plan.md`](evaluation-plan.md)) follow strict safeguards:

1. **Adult-Only Eligibility (18+)**: Every participant confirms age ≥ 18 prior to participation.
2. **Informed Voluntary Consent**: Written or recorded consent is obtained before collecting responses or telemetry.
3. **Identifier Separation**: Real names, student IDs, emails, and signed consent forms are **never stored** in the Git repository or combined with analytical datasets.
4. **Coded Logs**: Project documents reference participants exclusively via neutral codes (`P-01`, `P-02`, ...).
5. **Quotation Permission**: Verbatim quotes are published only with explicit participant permission and scrubbed of identifying context.

---

## 10. Legal Framework & Alignment Note

The design principles in this specification align with:
- **Law of the Republic of Kazakhstan No. 94-V (21 May 2013)** *"On Personal Data and Their Protection"* (consent-based processing, purpose limitation, access/deletion rights, data security, and protection from unauthorized disclosure), updated in 2026 by **Law No. 256-VIII (9 January 2026, effective July 2026)** *(modernizing terminology to digital resources, digital government, and digital objects)* and **Law No. 326-VIII (24 June 2026)** *(introducing distinct legal definitions for deletion, anonymization, masking, hashing, personal data security breaches, and statutory personal data identifiers)*.
- **International Best-Practice Principles** (GDPR-inspired data minimization, storage limitation, privacy by design/default, and pseudonymization/anonymization).

> **Compliance Disclaimer**: This document is a software-engineering privacy specification prepared for the diploma project. It does not constitute formal legal advice. Before launching a public production service, the final terms, retention periods, and hosting localization requirements must undergo independent legal compliance review.
