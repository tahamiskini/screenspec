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
import { DESIGN_SYSTEMS_PATH } from './design-systems/paths.ts';
import { designSystems } from './design-systems.ts';
import { Editor } from './editor/Editor.tsx';
import { ErrorBoundary } from './errors/ErrorBoundary.tsx';
import { AppFallback } from './errors/PanelFallback.tsx';
import { usePathname } from './router.tsx';
import { createQueryClient } from './screens-queries.ts';
import { Workspace } from './workspace.tsx';

// A separate chunk, so the live view's code loads only on /view/<name>.
const ViewPage = lazy(() =>
  import('./view/ViewPage.tsx').then((module) => ({ default: module.ViewPage })),
);

// A separate chunk, so the wizard's code loads only on /design-systems.
const DesignSystemsRoute = lazy(() =>
  import('./design-systems/routes.tsx').then((module) => ({ default: module.DesignSystemsRoute })),
);

const root = document.getElementById('root');
if (!root) {
  throw new Error('index.html has no #root element');
}

const queryClient = createQueryClient();

/** Chooses the page by the path: the live view, the design systems pages, or the editor. */
function Routes() {
  const pathname = usePathname();
  const viewMatch = pathname.match(/^\/view\/([^/]+)\/?$/);
  if (viewMatch?.[1]) {
    return (
      <Suspense fallback={null}>
        <ViewPage name={decodeURIComponent(viewMatch[1])} />
      </Suspense>
    );
  }
  if (DESIGN_SYSTEMS_PATH.test(pathname)) {
    return (
      <Suspense fallback={null}>
        <DesignSystemsRoute pathname={pathname} />
      </Suspense>
    );
  }
  return (
    <Workspace>
      <Editor />
    </Workspace>
  );
}

createRoot(root).render(
  <StrictMode>
    <ErrorBoundary fallback={(error) => <AppFallback error={error} />}>
      <QueryClientProvider client={queryClient}>
        <DesignSystemSourceProvider source={designSystems}>
          <Routes />
        </DesignSystemSourceProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  </StrictMode>,
);
