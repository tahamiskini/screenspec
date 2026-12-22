import { CssBaseline, createTheme, ThemeProvider } from '@mui/material';
import type { JSX } from 'react';
import { MUILoginScreen } from './MuiLoginScreen.tsx';
import { MUISettingsScreen } from './MuiSettingsScreen.tsx';

/** The routes of the MUI screens, written from the TSX export (ADR 34 decision 7). */
export const routes: Readonly<Record<string, () => JSX.Element>> = {
  '/mui-login': MUILoginScreen,
  '/mui-settings': MUISettingsScreen,
};

const theme = createTheme();

/** Wraps a MUI screen in the app's theme, as `design-systems/mui/frame.tsx` does for the canvas. */
export function MuiApp({ children }: { children: JSX.Element }) {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {children}
    </ThemeProvider>
  );
}
