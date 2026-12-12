import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/ibm-plex-mono/600.css';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import './ui/theme.css';
import './canvas/canvas.css';
import './builder.css';
import { QueryClientProvider } from '@tanstack/react-query';
import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { DesignSystemSourceProvider } from './design-system-context.tsx';
import { designSystems } from './design-systems.ts';
import { Editor } from './editor/Editor.tsx';
import { ErrorBoundary } from './errors/ErrorBoundary.tsx';
import { AppFallback } from './errors/PanelFallback.tsx';
import { createQueryClient } from './screens-queries.ts';
import { Workspace } from './workspace.tsx';

// A separate chunk, so the live view's code loads only on /view/<name>.
const ViewPage = lazy(() =>
  import('./view/ViewPage.tsx').then((module) => ({ default: module.ViewPage })),
);

const root = document.getElementById('root');
if (!root) {
  throw new Error('index.html has no #root element');
}

const queryClient = createQueryClient();

const viewMatch = window.location.pathname.match(/^\/view\/([^/]+)\/?$/);

createRoot(root).render(
  <StrictMode>
    <ErrorBoundary fallback={(error) => <AppFallback error={error} />}>
      <QueryClientProvider client={queryClient}>
        <DesignSystemSourceProvider source={designSystems}>
          {viewMatch?.[1] ? (
            <Suspense fallback={null}>
              <ViewPage name={decodeURIComponent(viewMatch[1])} />
            </Suspense>
          ) : (
            <Workspace>
              <Editor />
            </Workspace>
          )}
        </DesignSystemSourceProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  </StrictMode>,
);
