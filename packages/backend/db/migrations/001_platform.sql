CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  display_name VARCHAR(100) NOT NULL,
  avatar_url VARCHAR(500) NULL,
  bio TEXT NULL,
  timezone VARCHAR(64) NOT NULL DEFAULT 'UTC',
  role VARCHAR(32) NOT NULL DEFAULT 'learner',
  privacy_show_partners BOOLEAN NOT NULL DEFAULT FALSE,
  account_status VARCHAR(32) NOT NULL DEFAULT 'active' CHECK (account_status IN ('active', 'suspended', 'banned', 'deleted')),
  deleted_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (role IN ('learner', 'admin'))
);

CREATE TABLE learning_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic VARCHAR(64) NOT NULL,
  topic_tags TEXT[] NOT NULL DEFAULT '{}',
  knowledge_level SMALLINT NOT NULL CHECK (knowledge_level IN (1, 2, 3)),
  goal_category VARCHAR(64) NOT NULL,
  spoken_languages TEXT[] NOT NULL CHECK (cardinality(spoken_languages) > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, topic),
  CHECK (goal_category IN ('understanding_concept', 'practicing_exercises', 'preparing_assessment', 'completing_project'))
);

CREATE TABLE availability_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL CHECK (ends_at > starts_at),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE communities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(128) NOT NULL UNIQUE,
  slug VARCHAR(128) NOT NULL UNIQUE,
  description TEXT NULL,
  created_by_id UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE channels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id UUID NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
  title VARCHAR(128) NOT NULL,
  slug VARCHAR(128) NOT NULL,
  topic_domain VARCHAR(64) NOT NULL,
  description TEXT NULL,
  created_by_id UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (community_id, slug)
);

CREATE TABLE channel_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel_id UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, channel_id)
);

CREATE TABLE posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_type VARCHAR(32) NOT NULL CHECK (post_type IN ('question', 'explanation', 'material', 'progress')),
  body TEXT NOT NULL CHECK (length(body) >= 10),
  external_links TEXT[] NOT NULL DEFAULT '{}',
  is_hidden BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ NULL,
  CHECK (length(body) <= 5000)
);

CREATE TABLE post_acknowledgements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (post_id, user_id)
);

CREATE TABLE study_listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic_tags TEXT[] NOT NULL CHECK (cardinality(topic_tags) > 0),
  goal_category VARCHAR(64) NOT NULL CHECK (goal_category IN ('understanding_concept', 'practicing_exercises', 'preparing_assessment', 'completing_project')),
  goal_details TEXT NULL,
  author_level SMALLINT NOT NULL CHECK (author_level IN (1, 2, 3)),
  language VARCHAR(16) NOT NULL,
  scheduled_start_time TIMESTAMPTZ NOT NULL,
  duration_minutes SMALLINT NOT NULL CHECK (duration_minutes BETWEEN 15 AND 180),
  status VARCHAR(32) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'matched', 'closed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE listing_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES study_listings(id) ON DELETE CASCADE,
  respondent_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status VARCHAR(32) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'withdrawn')),
  notes TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (listing_id, respondent_id)
);

CREATE TABLE study_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL UNIQUE REFERENCES study_listings(id),
  user_a_id UUID NOT NULL REFERENCES users(id),
  user_b_id UUID NOT NULL REFERENCES users(id),
  status VARCHAR(32) NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'active', 'ended', 'cancelled', 'no_show')),
  scheduled_start_time TIMESTAMPTZ NOT NULL,
  duration_minutes SMALLINT NOT NULL,
  actual_start_time TIMESTAMPTZ NULL,
  ended_at TIMESTAMPTZ NULL,
  counted_duration_seconds INTEGER NOT NULL DEFAULT 0 CHECK (counted_duration_seconds >= 0),
  end_reason VARCHAR(32) NULL CHECK (end_reason IN ('manual_exit', 'scheduled_end', 'allowance_exhaustion', 'connection_interruption', 'blocked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (user_a_id != user_b_id),
  CHECK (duration_minutes BETWEEN 15 AND 180),
  last_seen_a_at TIMESTAMPTZ,
  last_seen_b_at TIMESTAMPTZ,
  disconnected_a_at TIMESTAMPTZ,
  disconnected_b_at TIMESTAMPTZ,
  accounted_until TIMESTAMPTZ,
  effective_end_at TIMESTAMPTZ
);

CREATE TABLE session_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES study_sessions(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES users(id),
  message_body TEXT NOT NULL CHECK (length(message_body) > 0),
  server_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE usage_ledgers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES study_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  utc_date DATE NOT NULL,
  counted_seconds INTEGER NOT NULL CHECK (counted_seconds > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (session_id, user_id, utc_date)
);

CREATE TABLE session_outcomes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL UNIQUE REFERENCES study_sessions(id) ON DELETE CASCADE,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  last_editor_id UUID NOT NULL REFERENCES users(id),
  approved_version_a INTEGER NULL CHECK (approved_version_a IS NULL OR approved_version_a = version),
  approved_version_b INTEGER NULL CHECK (approved_version_b IS NULL OR approved_version_b = version),
  topics_covered TEXT[] NOT NULL,
  outcome_notes TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE peer_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES study_sessions(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES users(id),
  recipient_id UUID NOT NULL REFERENCES users(id),
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  review_text TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (session_id, reviewer_id),
  CHECK (reviewer_id <> recipient_id)
);

CREATE TABLE friendships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  friend_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status VARCHAR(32) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (user_id != friend_id)
);

CREATE TABLE user_blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  blocker_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);

CREATE TABLE moderation_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES users(id),
  reported_id UUID NOT NULL REFERENCES users(id),
  session_id UUID NULL REFERENCES study_sessions(id),
  post_id UUID NULL REFERENCES posts(id),
  category VARCHAR(64) NOT NULL,
  description TEXT NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'dismissed', 'actioned')),
  resolved_by_id UUID NULL REFERENCES users(id),
  resolved_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX users_email_lower ON users (lower(email));
CREATE UNIQUE INDEX friendships_pair ON friendships
  (least(user_id, friend_id), greatest(user_id, friend_id));
CREATE UNIQUE INDEX one_accepted_response ON listing_responses (listing_id) WHERE status = 'accepted';
CREATE INDEX membership_by_channel ON channel_memberships (channel_id, user_id);
CREATE INDEX slot_by_user ON availability_slots (user_id, starts_at, ends_at);
CREATE INDEX channel_feed ON posts (channel_id, created_at DESC, id)
  WHERE NOT is_hidden AND deleted_at IS NULL;
CREATE INDEX channel_listings ON study_listings (channel_id, created_at DESC, id) WHERE status = 'open';
CREATE INDEX listing_start ON study_listings (scheduled_start_time);
CREATE INDEX listing_tags ON study_listings USING gin (topic_tags);
CREATE INDEX listing_author ON study_listings (author_id, status);
CREATE INDEX sessions_a ON study_sessions (user_a_id, scheduled_start_time)
  WHERE status IN ('scheduled', 'active');
CREATE INDEX sessions_b ON study_sessions (user_b_id, scheduled_start_time)
  WHERE status IN ('scheduled', 'active');
CREATE INDEX usage_by_day ON usage_ledgers (user_id, utc_date);
CREATE INDEX message_history ON session_messages (session_id, server_timestamp, id);
