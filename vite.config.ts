import { defineConfig } from 'vitest/config';

// A relative base lets the same build work on GitHub Pages (served from /atomic-workshop/) and locally.
export default defineConfig({
  base: './',
  test: { include: ['tests/unit/**/*.test.ts'] },
});
