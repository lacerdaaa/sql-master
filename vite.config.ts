import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Relative base so the build works from any static host or sub-path.
  base: './',
  optimizeDeps: {
    // PGlite resolves its wasm and data files relative to its own module.
    exclude: ['@electric-sql/pglite'],
  },
  worker: {
    format: 'es',
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
  },
  test: {
    environment: 'node',
    // PGlite runs long synchronous WASM calls; child processes keep the RPC with the runner responsive.
    pool: 'forks',
    include: ['tests/**/*.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
})
