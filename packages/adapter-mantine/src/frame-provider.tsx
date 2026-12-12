import {
  createTheme,
  type MantineColorSchemeManager,
  MantineProvider,
  Portal,
} from '@mantine/core';
import { type ReactNode, useMemo } from 'react';

/** The frame's colour scheme is always light and nothing stores it. */
const lightOnly: MantineColorSchemeManager = {
  get: () => 'light',
  set: () => {},
  subscribe: () => {},
  unsubscribe: () => {},
  clear: () => {},
};

/** What the builder passes to a component map's `provider` (see `ComponentMap.provider`). */
export interface FrameProviderProps {
  readonly children: ReactNode;
  /** The document the screen is rendered into: the canvas frame's, or the page's in the live view. */
  readonly frameDocument: Document;
  /**
   * "test" renders dropdowns in place, which jsdom needs; "default" renders them into the document's body,
   * as a browser does.
   */
  readonly env: 'default' | 'test';
}

/**
 * Mantine's provider for a screen shown in another document: light only, its root element and its
 * dropdowns (portals) in `frameDocument`.
 */
export function MantineFrameProvider({ children, frameDocument, env }: FrameProviderProps) {
  // useMemo for identity: a new theme object each render would re-render every Mantine component inside.
  const theme = useMemo(
    () =>
      createTheme({
        components: { Portal: Portal.extend({ defaultProps: { target: frameDocument.body } }) },
      }),
    [frameDocument],
  );
  return (
    <MantineProvider
      theme={theme}
      getRootElement={() => frameDocument.documentElement}
      colorSchemeManager={lightOnly}
      env={env}
    >
      {children}
    </MantineProvider>
  );
}
