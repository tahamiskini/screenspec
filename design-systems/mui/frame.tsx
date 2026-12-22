import createCache from '@emotion/cache';
import { CacheProvider } from '@emotion/react';
import { CssBaseline, createTheme, ThemeProvider } from '@mui/material';
import { type ReactNode, useMemo } from 'react';

const theme = createTheme();

/** Wraps the canvas. Put providers, fonts and a theme here; it replaces the provider of design-system.json. */
export function Frame({
  children,
  frameDocument,
}: {
  children?: ReactNode;
  frameDocument?: Document;
  env?: string;
}) {
  // One cache per document, so the styles land in the canvas frame and not in the builder's page
  const cache = useMemo(
    () => createCache({ key: 'frame', container: frameDocument?.head ?? document.head }),
    [frameDocument],
  );
  return (
    <CacheProvider value={cache}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        {children}
      </ThemeProvider>
    </CacheProvider>
  );
}
