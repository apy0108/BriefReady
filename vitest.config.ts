import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './apps/web/src'),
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
