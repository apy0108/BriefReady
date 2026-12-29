-- Durable pipeline job persistence for Cloudflare D1 (production)
-- Apply locally:  wrangler d1 migrations apply briefready-pipeline --local
-- Apply remote:   wrangler d1 migrations apply briefready-pipeline --remote

CREATE TABLE IF NOT EXISTS pipeline_jobs (
  job_id TEXT PRIMARY KEY,
  dedupe_key TEXT NOT NULL,
  source_fingerprint TEXT NOT NULL,
  analysis_mode TEXT NOT NULL,
  status TEXT NOT NULL,
  current_phase TEXT,
  failed_phase TEXT,
  job_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  completed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_pipeline_jobs_dedupe_status
  ON pipeline_jobs (dedupe_key, status);

CREATE INDEX IF NOT EXISTS idx_pipeline_jobs_updated_at
  ON pipeline_jobs (updated_at DESC);
