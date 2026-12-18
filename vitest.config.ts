import { existsSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// Local runs read development connection strings from .env; CI sets them in the workflow.
if (existsSync('.env')) process.loadEnvFile('.env');

export default defineConfig({
  test: {
    include: ['apps/*/src/**/*.test.{ts,tsx}', 'packages/*/src/**/*.test.ts', 'tools/*.test.ts'],
    // Database-backed tests skip themselves when SSCORPS_DATABASE_URL is unset.
    testTimeout: 30_000,
    hookTimeout: 60_000,
    fileParallelism: false,
  },
});
