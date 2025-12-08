import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts', 'src/vite-plugin.ts', 'src/hooks.ts'],
  format: ['esm'],
  dts: true,
  clean: true,
  external: ['svelte', '@sveltejs/kit', 'vite', 'playwright', 'playwright-core', /^chromium-bidi/],
});
