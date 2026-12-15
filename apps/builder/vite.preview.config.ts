import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/**
 * Builds the MCP App preview (ADR 33, `pnpm build:preview`) as one HTML file, `dist-preview/preview.html`,
 * with both design systems' components and CSS and every catalog inlined, so the host's sandbox needs no
 * network.
 */
export default defineConfig({
  plugins: [tailwindcss(), react(), viteSingleFile()],
  build: {
    outDir: 'dist-preview',
    emptyOutDir: true,
    rollupOptions: { input: 'preview.html' },
  },
});
