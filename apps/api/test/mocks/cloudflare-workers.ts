/**
 * Minimal Node/Vitest shim for the Cloudflare Workers runtime module `cloudflare:workers`.
 * Never used in production or wrangler builds — only aliased inside vitest.config.ts.
 */
export class WorkflowEntrypoint<Env = unknown, Params = unknown> {
  protected readonly ctx: unknown;
  protected readonly env: Env;

  constructor(ctx: unknown, env: Env) {
    this.ctx = ctx;
    this.env = env;
  }

  run(_event: Readonly<{ payload: Params }>, _step: unknown): Promise<unknown> {
    throw new Error('WorkflowEntrypoint.run must be implemented by subclass.');
  }
}

export class NonRetryableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NonRetryableError';
  }
}
