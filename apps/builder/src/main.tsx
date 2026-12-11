import '@mantine/core/styles.css';
import './builder.css';
import { Button, MantineProvider } from '@mantine/core';
import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Editor } from './editor/Editor.tsx';
import { EditorProvider } from './editor/EditorContext.tsx';
import { ErrorBoundary } from './errors/ErrorBoundary.tsx';
import { createQueryClient } from './screens-queries.ts';
import { builderTheme } from './theme.ts';
import { ViewPage } from './view/ViewPage.tsx';

const root = document.getElementById('root');
if (!root) {
  throw new Error('index.html has no #root element');
}

const queryClient = createQueryClient();

const viewMatch = window.location.pathname.match(/^\/view\/([^/]+)\/?$/);

createRoot(root).render(
  <StrictMode>
    <MantineProvider theme={builderTheme}>
      <ErrorBoundary
        fallback={(error) => (
          <div className="panel-error" role="alert">
            <p className="panel-error-title">The builder hit an error.</p>
            <p className="panel-error-message">{error.message}</p>
            <Button size="xs" variant="default" onClick={() => window.location.reload()}>
              Reload
            </Button>
          </div>
        )}
      >
        <QueryClientProvider client={queryClient}>
          {viewMatch?.[1] ? (
            <ViewPage name={decodeURIComponent(viewMatch[1])} />
          ) : (
            <EditorProvider>
              <Editor />
            </EditorProvider>
          )}
        </QueryClientProvider>
      </ErrorBoundary>
    </MantineProvider>
  </StrictMode>,
);
