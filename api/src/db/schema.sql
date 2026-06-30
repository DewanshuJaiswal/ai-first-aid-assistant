-- ============================================================================
-- Emergency First-Aid Assistant - PostgreSQL schema
-- Auto-applied by the postgres container on first boot.
-- Handles sessions, messages, triage state, protocol metadata,
-- image analyses, and the safety audit log.
-- (Protocol VECTORS live in ChromaDB, not here.)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";  -- for gen_random_uuid()

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE emergency_type AS ENUM (
    'choking', 'cpr', 'bleeding', 'burns', 'fracture',
    'stroke', 'heart_attack', 'seizure', 'allergic_reaction',
    'poisoning', 'drowning', 'snake_bite', 'heat_stroke', 'unknown'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE severity_level AS ENUM ('green', 'yellow', 'red');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------------------------------------------------------------------------
-- Sessions
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sessions (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  language          VARCHAR(10) NOT NULL DEFAULT 'en',
  latitude          DECIMAL(10, 8),
  longitude         DECIMAL(11, 8),
  current_emergency emergency_type,
  current_severity  severity_level DEFAULT 'green',
  triage_state      JSONB DEFAULT '{}'::jsonb,
  is_active         BOOLEAN DEFAULT true
);

-- ---------------------------------------------------------------------------
-- Messages
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS messages (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id     UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  role           VARCHAR(20) NOT NULL,
  content        TEXT NOT NULL,
  severity       severity_level,
  emergency_type emergency_type,
  metadata       JSONB DEFAULT '{}'::jsonb,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_messages_session ON messages(session_id, created_at);

-- ---------------------------------------------------------------------------
-- Triage steps (decision-tree progress)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS triage_steps (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id  UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  step_number INT NOT NULL,
  question    TEXT NOT NULL,
  user_answer TEXT,
  branch      VARCHAR(50),
  severity    severity_level,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_triage_session ON triage_steps(session_id, step_number);

-- ---------------------------------------------------------------------------
-- Protocol documents (metadata only; vectors in ChromaDB)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS protocol_documents (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title          VARCHAR(255) NOT NULL,
  source         VARCHAR(100) NOT NULL,
  emergency_type emergency_type NOT NULL,
  language       VARCHAR(10) NOT NULL DEFAULT 'en',
  version        VARCHAR(20),
  url            TEXT,
  indexed_at     TIMESTAMPTZ,
  chunk_count    INT DEFAULT 0
);

-- ---------------------------------------------------------------------------
-- Image analyses (optional, decision-support only)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS image_analyses (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id    UUID REFERENCES sessions(id) ON DELETE SET NULL,
  file_path     TEXT NOT NULL,
  analysis_text TEXT,
  severity      severity_level,
  disclaimer    TEXT NOT NULL DEFAULT 'Not a medical diagnosis. Seek professional help.',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Safety audit log
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS safety_events (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID REFERENCES sessions(id) ON DELETE SET NULL,
  event_type VARCHAR(50) NOT NULL,
  details    JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_safety_events_type ON safety_events(event_type, created_at);

-- ---------------------------------------------------------------------------
-- updated_at trigger for sessions
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sessions_updated_at ON sessions;
CREATE TRIGGER trg_sessions_updated_at
  BEFORE UPDATE ON sessions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
