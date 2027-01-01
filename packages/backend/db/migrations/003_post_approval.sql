ALTER TABLE posts ADD COLUMN publication_status text NOT NULL DEFAULT 'published'
  CHECK (publication_status IN ('pending', 'published', 'rejected'));

CREATE INDEX posts_pending_by_channel ON posts(channel_id, created_at, id)
  WHERE publication_status = 'pending' AND NOT is_hidden AND deleted_at IS NULL;
