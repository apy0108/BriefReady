import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './apps/web/src'),
      'cloudflare:workers': path.resolve(
        import.meta.dirname,
        './apps/api/test/mocks/cloudflare-workers.ts',
      ),
    },
  },
  test: {
    globals: true,
    environment: 'node',
    include: [
      'apps/api/test/**/*.test.ts',
      'apps/web/src/**/*.test.{ts,tsx}',
      'packages/*/test/**/*.test.ts',
      'tests/**/*.test.ts',
    ],
    clearMocks: true,
  },
});
