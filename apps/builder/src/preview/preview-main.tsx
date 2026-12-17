import '../ui/theme.css';
import '../canvas/canvas.css';
import { App } from '@modelcontextprotocol/ext-apps';
import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { DesignSystemSourceProvider } from '../design-system-context.tsx';
import { designSystems } from '../design-systems.ts';
import { createQueryClient } from '../screens-queries.ts';
import { captureSource } from './capture-mode.ts';
import { PreviewApp } from './PreviewApp.tsx';
import { connectPreview } from './preview-source.ts';

// The entry of the single-file MCP App (ADR 33): no dev API, no network. The spec arrives in the tool result.
const root = document.getElementById('root');
if (!root) {
  throw new Error('preview.html has no #root element');
}

// In capture mode (ADR 35) a picture-taking browser hands the screen over: no host, no padding
const captured = captureSource(window);
if (captured) {
  // The page around the screen is the browser's plain white, as in an app, not the builder's paper
  document.documentElement.dataset.capture = '';
}
const source =
  captured ?? connectPreview(new App({ name: 'screen-builder-preview', version: '0.0.0' }));

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={createQueryClient()}>
      <DesignSystemSourceProvider source={designSystems}>
        <PreviewApp source={source} capture={captured !== undefined} />
      </DesignSystemSourceProvider>
    </QueryClientProvider>
  </StrictMode>,
);
