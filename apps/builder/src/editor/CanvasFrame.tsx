import mono400 from '@fontsource/ibm-plex-mono/400.css?inline';
import mono500 from '@fontsource/ibm-plex-mono/500.css?inline';
import mono600 from '@fontsource/ibm-plex-mono/600.css?inline';
import sans400 from '@fontsource/ibm-plex-sans/400.css?inline';
import sans500 from '@fontsource/ibm-plex-sans/500.css?inline';
import sans600 from '@fontsource/ibm-plex-sans/600.css?inline';
import {
  createTheme,
  type MantineColorSchemeManager,
  MantineProvider,
  Portal,
} from '@mantine/core';
import mantineStyles from '@mantine/core/styles.css?inline';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import canvasStyles from '../canvas/canvas.css?inline';
import { deviceById, frameLayout } from './device-width.ts';
import { useDevice, useFrame, useSetFrame } from './frame-context.tsx';
import { useWellSize } from './use-well-size.ts';

/**
 * The design system's styles, the Plex fonts for the canvas chrome (a frame has its own font set, so the
 * page's fonts don't reach it) and the canvas's own styles, written into the frame's `head`.
 */
const FRAME_STYLES =
  mantineStyles + [sans400, sans500, sans600, mono400, mono500, mono600].join('') + canvasStyles;

/** The frame's empty page. The doctype keeps it out of quirks mode, and the attribute marks it as ready. */
const FRAME_PAGE =
  '<!doctype html><html lang="en" data-canvas-frame><head><meta charset="utf-8"></head><body></body></html>';

/**
 * Mantine's `env` for the canvas. Tests use "test", which renders dropdowns in place; the browser uses
 * "default", which renders them in the portal target, the frame's body.
 */
export const CanvasEnvContext = createContext<'default' | 'test'>('default');

/** The frame's colour scheme is always light and nothing stores it. */
const frameColorScheme: MantineColorSchemeManager = {
  get: () => 'light',
  set: () => {},
  subscribe: () => {},
  unsubscribe: () => {},
  clear: () => {},
};

/**
 * Writes the empty page into the iframe's document, once, and returns the document. A browser may
 * replace a fresh iframe's document after its load event, so the frame calls this again from `onLoad`.
 */
function preparePage(element: HTMLIFrameElement): Document | null {
  const page = element.contentDocument;
  if (!page) return null;
  if (!page.documentElement.hasAttribute('data-canvas-frame')) {
    page.open();
    page.write(FRAME_PAGE);
    page.close();
  }
  return page;
}

/**
 * The canvas well's sheet: a same-origin iframe that the canvas is rendered into with a portal, so the
 * editor store, contexts and error boundaries stay shared (ADR 28). The design system's CSS and the
 * canvas CSS go into the frame's own document, and its Mantine provider and portals target that document.
 * The frame is as tall as its content, so the well scrolls, and as wide as the chosen device. A device
 * wider than the well is scaled down with a transform; the sheet takes the scaled size.
 */
export function CanvasFrame({ children }: { children: ReactNode }) {
  const frame = useFrame();
  const setFrame = useSetFrame();
  const [device] = useDevice();
  const env = useContext(CanvasEnvContext);
  const [sheet, setSheet] = useState<HTMLDivElement | null>(null);
  const well = useWellSize(sheet);
  const [contentHeight, setContentHeight] = useState(0);

  const attach = useCallback(
    (element: HTMLIFrameElement) => {
      const page = preparePage(element);
      if (page) setFrame({ element, document: page });
    },
    [setFrame],
  );
  // useCallback for identity: React detaches and re-attaches a ref whose function changes.
  const frameRef = useCallback(
    (element: HTMLIFrameElement | null) => {
      if (!element) return;
      attach(element);
      return () => setFrame(null);
    },
    [attach, setFrame],
  );

  // Effect: the content's height comes from the frame's own layout. The frame's window makes the
  // observer, as the page is not the one being observed.
  useEffect(() => {
    const page = frame?.document;
    const Observer = page?.defaultView?.ResizeObserver;
    if (!page || !Observer) return;
    const observer = new Observer(() => setContentHeight(page.body.offsetHeight));
    observer.observe(page.body);
    return () => observer.disconnect();
  }, [frame]);

  // useMemo for identity: a new theme object each render would re-render every Mantine component in the canvas.
  const provider = useMemo(() => {
    if (!frame) return null;
    const { document: page } = frame;
    // Mantine's own theme plus one change: dropdowns render into the frame's body, not the page's.
    const theme = createTheme({
      components: { Portal: Portal.extend({ defaultProps: { target: page.body } }) },
    });
    return { theme, getRootElement: () => page.documentElement };
  }, [frame]);

  const layout = frameLayout(deviceById(device), well.width);
  const { scale } = layout;
  const height = Math.max(contentHeight, Math.ceil(well.height / scale));

  return (
    <div
      ref={setSheet}
      className="sheet relative mx-auto overflow-hidden rounded-sm bg-white outline-[1.5px] outline-ink"
      style={{
        width: layout.width === null ? undefined : Math.round(layout.width * scale),
        height: Math.round(height * scale),
      }}
    >
      <iframe
        ref={frameRef}
        title="Canvas frame"
        className="canvas-frame block origin-top-left border-0"
        style={{
          width: layout.width ?? '100%',
          height,
          transform: scale === 1 ? undefined : `scale(${scale})`,
        }}
        onLoad={(event) => {
          if (event.currentTarget.contentDocument !== frame?.document) attach(event.currentTarget);
        }}
      />
      <div className="frame-shield hidden absolute inset-0" aria-hidden="true" />
      {frame &&
        provider && [
          createPortal(
            <style data-canvas-styles="">{FRAME_STYLES}</style>,
            frame.document.head,
            'styles',
          ),
          createPortal(
            <MantineProvider
              theme={provider.theme}
              getRootElement={provider.getRootElement}
              colorSchemeManager={frameColorScheme}
              env={env}
            >
              {children}
            </MantineProvider>,
            frame.document.body,
            'canvas',
          ),
        ]}
    </div>
  );
}
