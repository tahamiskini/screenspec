import '@mantine/core/styles.css';
import './builder.css';
import { MantineProvider } from '@mantine/core';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Editor } from './editor/Editor.tsx';
import { EditorProvider } from './editor/EditorContext.tsx';
import { builderTheme } from './theme.ts';
import { ViewPage } from './view/ViewPage.tsx';

const root = document.getElementById('root');
if (!root) {
  throw new Error('index.html has no #root element');
}

const viewMatch = window.location.pathname.match(/^\/view\/([^/]+)\/?$/);

createRoot(root).render(
  <StrictMode>
    <MantineProvider theme={builderTheme}>
      {viewMatch?.[1] ? (
        <ViewPage name={decodeURIComponent(viewMatch[1])} />
      ) : (
        <EditorProvider>
          <Editor />
        </EditorProvider>
      )}
    </MantineProvider>
  </StrictMode>,
);
