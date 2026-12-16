import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    conditions: ['node'],
  },
  ssr: {
    external: ['node:sqlite'],
  },
  test: {
    environment: 'node',
    pool: 'forks',
  },
});
