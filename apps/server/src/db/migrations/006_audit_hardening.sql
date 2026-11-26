-- Additive Phase 2 hardening migration (applied programmatically in migrator.ts for SQLite & PostgreSQL parity)
CREATE UNIQUE INDEX IF NOT EXISTS idx_skills_global_slug
  ON skills(slug)
  WHERE owner_user_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_usage_events_created_user
  ON usage_events(created_at, user_id);
