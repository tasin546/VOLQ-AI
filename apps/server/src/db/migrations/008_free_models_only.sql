-- Additive migration 008: per-connection "Import free models only" preference and pricing telemetry (SQLite + PostgreSQL parity)
ALTER TABLE connections ADD COLUMN IF NOT EXISTS free_models_only INTEGER NOT NULL DEFAULT 0;
ALTER TABLE connections ADD COLUMN IF NOT EXISTS pricing_supported INTEGER;
ALTER TABLE connections ADD COLUMN IF NOT EXISTS total_models_count INTEGER;
ALTER TABLE connections ADD COLUMN IF NOT EXISTS free_models_count INTEGER;
