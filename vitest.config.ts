import { defineConfig } from 'vitest/config'

// Unit tests for the pure learning logic (scoring, tracking, memory, plans). No browser, no network.
export default defineConfig({
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
})
