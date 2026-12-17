import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/** The demo app: the screens in `src/` as a running app, for the visual check (ADR 35). */
export default defineConfig({
  plugins: [react()],
  server: { port: 5190, strictPort: true },
  preview: { port: 5190, strictPort: true },
});
