CREATE TABLE channel_admins (
  channel_id UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (channel_id, user_id)
);

INSERT INTO channel_admins (channel_id, user_id)
SELECT id, created_by_id FROM channels
ON CONFLICT DO NOTHING;
