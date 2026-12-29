import type { PipelineJob } from '@briefready/shared-types';

/**
 * Durable async storage contract for multi-phase pipeline jobs.
 * - Production (Cloudflare Workers): D1PipelineJobStore (via env.PIPELINE_DB)
 * - Automated tests & local dev without D1: InMemoryPipelineJobStore
 */
export interface PipelineJobStore {
  get(jobId: string): Promise<PipelineJob | null>;
  save(job: PipelineJob): Promise<void>;
  findActiveByKey(dedupeKey: string): Promise<PipelineJob | null>;
}

/**
 * Jobs stuck in pending/running longer than 15 minutes with no heartbeat update
 * are treated as abandoned so they cannot permanently block new submissions.
 */
export const STALE_ACTIVE_JOB_MS = 15 * 60 * 1000;

function isJobFreshlyActive(job: PipelineJob, nowMs = Date.now()): boolean {
  if (job.status !== 'pending' && job.status !== 'running') return false;
  const updatedMs = Date.parse(job.updatedAt);
  if (!Number.isFinite(updatedMs)) return false;
  return nowMs - updatedMs < STALE_ACTIVE_JOB_MS;
}

export class InMemoryPipelineJobStore implements PipelineJobStore {
  private readonly jobs = new Map<string, PipelineJob>();

  async get(jobId: string): Promise<PipelineJob | null> {
    const job = this.jobs.get(jobId);
    return job ? structuredClone(job) : null;
  }

  async save(job: PipelineJob): Promise<void> {
    this.jobs.set(job.jobId, structuredClone(job));
  }

  async findActiveByKey(dedupeKey: string): Promise<PipelineJob | null> {
    for (const job of this.jobs.values()) {
      const key = `${job.sourceFingerprint}:${job.analysisMode}`;
      if (key === dedupeKey && isJobFreshlyActive(job)) {
        return structuredClone(job);
      }
    }
    return null;
  }
}

interface PipelineJobRow {
  job_json: string;
}

/**
 * Production Cloudflare D1-backed job store.
 * Persists full job metadata, phase states, and validated phase outputs across
 * Worker isolates, browser refreshes, and Workflow retries.
 */
export class D1PipelineJobStore implements PipelineJobStore {
  constructor(private readonly db: D1Database) {}

  async get(jobId: string): Promise<PipelineJob | null> {
    const row = await this.db
      .prepare('SELECT job_json FROM pipeline_jobs WHERE job_id = ? LIMIT 1')
      .bind(jobId)
      .first<PipelineJobRow>();

    if (!row?.job_json) return null;
    return JSON.parse(row.job_json) as PipelineJob;
  }

  async save(job: PipelineJob): Promise<void> {
    const dedupeKey = `${job.sourceFingerprint}:${job.analysisMode}`;
    await this.db
      .prepare(
        `INSERT INTO pipeline_jobs (
          job_id,
          dedupe_key,
          source_fingerprint,
          analysis_mode,
          status,
          current_phase,
          failed_phase,
          job_json,
          created_at,
          updated_at,
          completed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(job_id) DO UPDATE SET
          dedupe_key = excluded.dedupe_key,
          source_fingerprint = excluded.source_fingerprint,
          analysis_mode = excluded.analysis_mode,
          status = excluded.status,
          current_phase = excluded.current_phase,
          failed_phase = excluded.failed_phase,
          job_json = excluded.job_json,
          updated_at = excluded.updated_at,
          completed_at = excluded.completed_at`,
      )
      .bind(
        job.jobId,
        dedupeKey,
        job.sourceFingerprint,
        job.analysisMode,
        job.status,
        job.currentPhase,
        job.failedPhase,
        JSON.stringify(job),
        job.createdAt,
        job.updatedAt,
        job.completedAt,
      )
      .run();
  }

  async findActiveByKey(dedupeKey: string): Promise<PipelineJob | null> {
    const cutoffIso = new Date(Date.now() - STALE_ACTIVE_JOB_MS).toISOString();
    const row = await this.db
      .prepare(
        `SELECT job_json FROM pipeline_jobs
         WHERE dedupe_key = ? AND status IN ('pending', 'running') AND updated_at > ?
         ORDER BY updated_at DESC
         LIMIT 1`,
      )
      .bind(dedupeKey, cutoffIso)
      .first<PipelineJobRow>();

    if (!row?.job_json) return null;
    return JSON.parse(row.job_json) as PipelineJob;
  }
}

export const defaultPipelineJobStore = new InMemoryPipelineJobStore();
