import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/**
 * Builds the MCP App preview (ADR 33, `pnpm build:preview`) as one HTML file, `dist-preview/preview.html`,
 * with the components and CSS of every design system found (hand-written adapters and `design-systems/*`) and every catalog inlined, so the host's sandbox needs no
 * network.
 */
export default defineConfig({
  plugins: [tailwindcss(), react(), viteSingleFile()],
  // A library linked from a folder must use the preview's React, not its own copy (ADR 34)
  resolve: { dedupe: ['react', 'react-dom'] },
  build: {
    outDir: 'dist-preview',
    emptyOutDir: true,
    rollupOptions: { input: 'preview.html' },
  },
});
