import { defineConfig } from 'vitest/config';

// Unit tests live next to the code (src/**/*.test.ts).
// tests/*.spec.ts are Playwright tests and must not be picked up by vitest.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
