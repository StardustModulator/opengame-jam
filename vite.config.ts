import { defineConfig } from 'vite';
export default defineConfig({ base: './', build: { target: 'es2022', assetsInlineLimit: 0,
  // one script: scripts/portable.mjs inlines it, and file:// cannot load a second chunk
  rollupOptions: { output: { inlineDynamicImports: true } }, chunkSizeWarningLimit: 900 } });
