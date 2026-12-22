import { CssBaseline, createTheme, ThemeProvider } from '@mui/material';
import { type ComponentType, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import * as screenModule from './Screen.tsx';

const theme = createTheme();

/** The screen the agent wrote: its default export, else the one component it exports by name. */
function pickScreen(): ComponentType | undefined {
  const exports: Record<string, unknown> = { ...screenModule };
  if (typeof exports.default === 'function') return exports.default as ComponentType;
  const components = Object.values(exports).filter((value) => typeof value === 'function');
  return components[0] as ComponentType | undefined;
}

const Screen = pickScreen();

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {Screen ? <Screen /> : null}
    </ThemeProvider>
  </StrictMode>,
);
