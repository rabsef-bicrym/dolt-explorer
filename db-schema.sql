CREATE TABLE dolt_store_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
CREATE TABLE dolt_records (
      pointer TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      session_key TEXT,
      level TEXT NOT NULL CHECK (level IN ('turn', 'leaf', 'bindle')),
      event_ts_ms INTEGER NOT NULL,
      token_count INTEGER NOT NULL DEFAULT 0,
      token_count_method TEXT NOT NULL DEFAULT 'estimateTokens' CHECK (token_count_method IN ('estimateTokens', 'fallback')),
      payload_json TEXT,
      finalized_at_reset INTEGER NOT NULL DEFAULT 0 CHECK (finalized_at_reset IN (0, 1)),
      created_at_ms INTEGER NOT NULL,
      updated_at_ms INTEGER NOT NULL
    );
CREATE TABLE dolt_lineage (
      parent_pointer TEXT NOT NULL,
      child_pointer TEXT NOT NULL,
      child_index INTEGER NOT NULL,
      child_level TEXT NOT NULL CHECK (child_level IN ('turn', 'leaf', 'bindle')),
      created_at_ms INTEGER NOT NULL,
      PRIMARY KEY (parent_pointer, child_pointer),
      FOREIGN KEY (parent_pointer) REFERENCES dolt_records(pointer) ON DELETE CASCADE,
      FOREIGN KEY (child_pointer) REFERENCES dolt_records(pointer) ON DELETE CASCADE
    );
CREATE TABLE dolt_active_lane (
      session_id TEXT NOT NULL,
      session_key TEXT,
      level TEXT NOT NULL CHECK (level IN ('turn', 'leaf', 'bindle')),
      pointer TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
      last_event_ts_ms INTEGER NOT NULL,
      updated_at_ms INTEGER NOT NULL,
      PRIMARY KEY (session_id, level, pointer),
      FOREIGN KEY (pointer) REFERENCES dolt_records(pointer) ON DELETE CASCADE
    );
CREATE INDEX idx_dolt_records_session_level_event
    ON dolt_records(session_id, level, event_ts_ms, pointer);
CREATE INDEX idx_dolt_records_session_key_level_event
    ON dolt_records(session_key, level, event_ts_ms, pointer);
CREATE INDEX idx_dolt_records_session_level_finalized
    ON dolt_records(session_id, level, finalized_at_reset, event_ts_ms);
CREATE INDEX idx_dolt_lineage_parent_index
    ON dolt_lineage(parent_pointer, child_index, child_pointer);
CREATE INDEX idx_dolt_lineage_child
    ON dolt_lineage(child_pointer);
CREATE INDEX idx_dolt_active_lane_lookup
    ON dolt_active_lane(session_id, level, is_active, last_event_ts_ms, pointer);
CREATE INDEX idx_dolt_active_lane_session_key
    ON dolt_active_lane(session_key, level, is_active, last_event_ts_ms, pointer);
