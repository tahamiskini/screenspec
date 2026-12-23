/**
 * The wizard's live preview. The library is not installed anywhere yet, so its files are imported straight
 * from its folder through Vite's `/@fs/` URLs. `link` makes the dev server allow that folder for the
 * session (`allowFolder` in vite.config.ts), and its answer lists the file of each module specifier
 * (`moduleFiles`). Each sample is drawn in its own iframe that holds the library's CSS and nothing of the
 * builder's, inside the chosen provider, and an error boundary turns a component that cannot draw into a
 * reason, which the wizard shows as the "renders" state. Tests supply their own loader.
 */
import { useQuery } from '@tanstack/react-query';
import {
  type ComponentType,
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import type { InspectedExport, LinkResponse } from '../design-systems-api.ts';
import { ErrorBoundary } from '../errors/ErrorBoundary.tsx';
import { frameContentHeight } from '../frame-height.ts';
import { parseRowValue, type ThemeChoice } from './draft-file.ts';
import type { RenderReport } from './use-wizard.ts';

/** What a library's modules are loaded for: the design system, every module the previews draw from, and its frame. */
export interface LibraryContext {
  /** The design system's name: the folder an installed package is imported from. */
  readonly name: string;
  /** Every module specifier the previews import from (`@scope/ui`): an installed package is bundled once for all of them. */
  readonly modules: readonly string[];
  /** The `frame.tsx` the wizard started, which replaces the provider. `version` changes when it is reloaded. */
  readonly frame?: { readonly file: string; readonly version: number };
}

/** The `Frame` a `frame.tsx` exports. */
export type FrameComponent = ComponentType<{
  children?: ReactNode;
  frameDocument: Document;
  env: string;
}>;

/** How the preview gets a library's code and styles. */
export interface LibraryLoader {
  /** The exports of a module specifier such as `orbit-ui/avatar`. */
  readonly module: (
    link: LinkResponse,
    specifier: string,
    context: LibraryContext,
  ) => Promise<Record<string, unknown>>;
  /** The `Frame` of the frame file the wizard started. */
  readonly frame: (link: LinkResponse, context: LibraryContext) => Promise<FrameComponent>;
  /** The text of a CSS file specifier such as `orbit-ui/styles.css`. */
  readonly css: (link: LinkResponse, specifier: string) => Promise<string>;
}

function fileOf(link: LinkResponse, specifier: string): string {
  const file = link.moduleFiles[specifier];
  if (!file) throw new Error(`${specifier} has no file to load. Check the package's "exports".`);
  return file;
}

interface Bundle {
  readonly modules: Record<string, Record<string, unknown>>;
  /** Why a module could not be loaded, by specifier. */
  readonly failures: Record<string, string>;
  readonly Frame?: FrameComponent;
}

const bundles = new Map<string, Promise<Bundle>>();

/** The dev server's one bundle of an installed package's modules and the frame (`server/library-preview.ts`). */
function loadBundle(
  { npm }: LinkResponse,
  { name, modules, frame }: LibraryContext,
): Promise<Bundle> {
  // The version is in the address because the browser keeps a module for as long as the page is open
  const url = `/@library-preview/${name}/bundle.mjs?m=${encodeURIComponent([...modules].sort().join(','))}&f=${frame ? 1 : 0}&t=${frame?.version ?? 0}&v=${npm?.version ?? ''}`;
  const cached = bundles.get(url);
  if (cached) return cached;
  const loading = import(/* @vite-ignore */ url) as Promise<Bundle>;
  bundles.set(url, loading);
  // A failed load is not kept, so a fixed frame.tsx is tried again
  loading.catch(() => bundles.delete(url));
  return loading;
}

/**
 * Imports from the library's folder through the dev server. An installed package goes through its bundle
 * instead of `/@fs/`, which serves CommonJS dependencies unconverted.
 */
export const fsLoader: LibraryLoader = {
  module: async (link, specifier, context) => {
    if (link.npm) {
      const { modules, failures } = await loadBundle(link, context);
      const found = modules[specifier];
      if (!found)
        throw new Error(failures[specifier] ?? `${specifier} is not in the preview bundle.`);
      return found;
    }
    return (await import(/* @vite-ignore */ `/@fs${fileOf(link, specifier)}`)) as Record<
      string,
      unknown
    >;
  },
  frame: async (link, context) => {
    const { Frame } = await loadBundle(link, context);
    if (!Frame) throw new Error('frame.tsx does not export a Frame component.');
    return Frame;
  },
  css: async (link, specifier) =>
    (
      (await import(/* @vite-ignore */ `/@fs${fileOf(link, specifier)}?inline`)) as {
        default: string;
      }
    ).default,
};

const LoaderContext = createContext<LibraryLoader>(fsLoader);

/** Gives the previews below another loader, for tests. */
export const LibraryLoaderProvider = LoaderContext.Provider;

/** What every preview in the wizard shares: the library, the theme and where reports go. */
export interface PreviewTheme {
  readonly link: LinkResponse;
  /** The design system's name, every module the previews import from, and the frame: see {@link LibraryContext}. */
  readonly library: LibraryContext;
  readonly theme: ThemeChoice;
  /** The module the chosen provider is imported from. */
  readonly providerModule: string | undefined;
  /** Identifies the theme, so previews draw again, and report again, when it changes. */
  readonly themeKey: string;
  readonly report: (key: string, report: RenderReport) => void;
}

const PreviewThemeContext = createContext<PreviewTheme | null>(null);

/** Gives the previews below their library and theme. */
export const PreviewThemeProvider = PreviewThemeContext.Provider;

function usePreviewTheme(): PreviewTheme {
  const value = useContext(PreviewThemeContext);
  if (!value) throw new Error('A preview needs a <PreviewThemeProvider>');
  return value;
}

function useLibraryModule(specifier: string | undefined) {
  const loader = useContext(LoaderContext);
  const { link, library } = usePreviewTheme();
  return useQuery({
    queryKey: ['library-module', link.folder, specifier, library.modules, library.frame?.version],
    queryFn: () => loader.module(link, specifier ?? '', library),
    enabled: specifier !== undefined,
    staleTime: Number.POSITIVE_INFINITY,
  });
}

function useLibraryCss(link: LinkResponse, specifiers: readonly string[]) {
  const loader = useContext(LoaderContext);
  return useQuery({
    queryKey: ['library-css', link.folder, specifiers],
    queryFn: async () =>
      (await Promise.all(specifiers.map((css) => loader.css(link, css)))).join('\n'),
    staleTime: Number.POSITIVE_INFINITY,
  });
}

const FRAME_PAGE =
  '<!doctype html><html lang="en" data-preview-frame><head><meta charset="utf-8"></head><body style="margin:0;padding:12px"></body></html>';

function preparePage(element: HTMLIFrameElement): Document | null {
  const page = element.contentDocument;
  if (!page) return null;
  if (!page.documentElement.hasAttribute('data-preview-frame')) {
    page.open();
    page.write(FRAME_PAGE);
    page.close();
  }
  return page;
}

/** A white sheet: an iframe with `css` in its head that `children` are rendered into. */
export function PreviewFrame({
  css,
  title,
  children,
}: {
  css: string;
  title: string;
  /** What to draw; a function gets the frame's document, which a `frame.tsx` needs for its styles. */
  children: ReactNode | ((page: Document) => ReactNode);
}) {
  const [page, setPage] = useState<Document | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(48);
  // useCallback for identity: React detaches and re-attaches a ref whose function changes.
  const frameRef = useCallback((element: HTMLIFrameElement | null) => {
    if (!element) return;
    frame.current = element;
    setPage(preparePage(element));
    return () => {
      frame.current = null;
      setPage(null);
    };
  }, []);

  // Effect: the height comes from the frame's own layout, observed with the frame's window.
  useEffect(() => {
    const Observer = page?.defaultView?.ResizeObserver;
    if (!page || !Observer) return;
    const observer = new Observer(() => {
      if (frame.current)
        setHeight(
          Math.max(
            frameContentHeight(frame.current, () => page.body.scrollHeight),
            24,
          ),
        );
    });
    observer.observe(page.body);
    return () => observer.disconnect();
  }, [page]);

  return (
    // A fixed height, so that measuring the frame moves nothing around it
    <div
      className="box-content overflow-hidden rounded-sm border border-ink/35 bg-white"
      style={{ height }}
    >
      <iframe
        ref={frameRef}
        title={title}
        className="block w-full border-0"
        style={{ height }}
        onLoad={(event) => {
          if (event.currentTarget.contentDocument !== page)
            setPage(preparePage(event.currentTarget));
        }}
      />
      {page && [
        createPortal(<style>{css}</style>, page.head, 'css'),
        createPortal(
          typeof children === 'function' ? children(page) : children,
          page.body,
          'content',
        ),
      ]}
    </div>
  );
}

/** Reports that its component drew, or why not, once it is on screen. */
function Report({ id, report }: { id: string; report: RenderReport }) {
  const theme = usePreviewTheme();
  // Effect: tells the wizard (outside this tree) what happened.
  useEffect(() => theme.report(id, report), [theme, id, report]);
  return null;
}

function message(error: unknown): string {
  return error instanceof Error ? error.message.split('\n')[0] || String(error) : String(error);
}

function Unavailable({ id, reason }: { id: string; reason: string }) {
  return (
    <div className="flex min-h-9 w-full items-center gap-1.5 rounded-sm border-[1.5px] border-dashed border-region bg-panel px-2.5 py-1 text-xs text-muted-foreground">
      {reason}
      <Report id={id} report={reason} />
    </div>
  );
}

/** The `Frame` of the `frame.tsx` the wizard started, loaded again whenever it is reloaded. */
function useFrameModule() {
  const loader = useContext(LoaderContext);
  const { link, library } = usePreviewTheme();
  return useQuery({
    queryKey: ['library-frame', link.folder, library.modules, library.frame?.version],
    queryFn: () => loader.frame(link, library),
    enabled: library.frame !== undefined,
    staleTime: Number.POSITIVE_INFINITY,
  });
}

/**
 * A frame with the library's CSS, inside its provider, or inside the `Frame` of a `frame.tsx` when the wizard
 * started one. Throws what failed to load, for a boundary above.
 */
function LibraryFrame({ title, children }: { title: string; children: ReactNode }) {
  const { link, library, theme, providerModule } = usePreviewTheme();
  const css = useLibraryCss(link, theme.css);
  const providerExports = useLibraryModule(library.frame ? undefined : providerModule);
  const frameModule = useFrameModule();
  if (css.error) throw css.error;
  if (providerExports.error) throw providerExports.error;
  if (frameModule.error) throw frameModule.error;
  if (css.isPending || (library.frame && frameModule.isPending)) {
    return <p className="text-xs text-muted-foreground">Loading…</p>;
  }
  if (frameModule.data) {
    const Frame = frameModule.data;
    return (
      <PreviewFrame css={css.data ?? ''} title={title}>
        {(page) => (
          <Frame frameDocument={page} env="default">
            {children}
          </Frame>
        )}
      </PreviewFrame>
    );
  }
  if (providerModule !== undefined && providerExports.isPending) {
    return <p className="text-xs text-muted-foreground">Loading…</p>;
  }
  const Provider = theme.provider
    ? (providerExports.data?.[theme.provider] as
        | ComponentType<{ children?: ReactNode }>
        | undefined)
    : undefined;
  if (theme.provider && !Provider) {
    throw new Error(`The provider ${theme.provider} is not exported at run time.`);
  }
  const props = Object.fromEntries(
    theme.props
      .filter((row) => row.key.trim() !== '')
      .map((row) => [row.key.trim(), parseRowValue(row.value)]),
  );
  return (
    <PreviewFrame css={css.data ?? ''} title={title}>
      {Provider ? <Provider {...props}>{children}</Provider> : children}
    </PreviewFrame>
  );
}

/** Draws `children` in the library's frame; a failure shows as a dashed box with its reason. */
export function LibrarySample({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <ErrorBoundary fallback={(error) => <Unavailable id={id} reason={message(error)} />}>
      <LibraryFrame title={title}>
        {children}
        <Report id={id} report />
      </LibraryFrame>
    </ErrorBoundary>
  );
}

/** Sample props for a component: what it needs to draw, and its name as the text. */
export function sampleProps(entry: InspectedExport): Record<string, unknown> {
  const props: Record<string, unknown> = {};
  for (const [name, prop] of Object.entries(entry.def?.props ?? {})) {
    if (name === 'children') {
      props.children = entry.name;
    } else if (prop.required) {
      const { type } = prop;
      if (type.kind === 'enum') props[name] = type.values[0];
      else if (type.kind === 'literal') props[name] = type.value;
      else if (type.kind === 'string' || type.kind === 'node') props[name] = entry.name;
      else if (type.kind === 'number') props[name] = 1;
    }
  }
  return props;
}

function Drawn({ entry }: { entry: InspectedExport }) {
  const loaded = useLibraryModule(entry.module);
  if (loaded.error) throw loaded.error;
  if (!loaded.data) return <p className="text-xs text-muted-foreground">Loading…</p>;
  const Component = (entry.kind === 'default' ? loaded.data.default : loaded.data[entry.name]) as
    | ComponentType<Record<string, unknown>>
    | undefined;
  if (!Component) throw new Error(`${entry.name} is not exported at run time.`);
  return <Component {...sampleProps(entry)} />;
}

/** One export drawn with sample props, in the library's frame and provider. Reports under `reportId`. */
export function ComponentPreview({
  entry,
  reportId,
}: {
  entry: InspectedExport;
  reportId: string;
}) {
  return (
    <LibrarySample id={reportId} title={`Preview of ${entry.name}`}>
      <Drawn entry={entry} />
    </LibrarySample>
  );
}

function Boxes() {
  const box = 'rounded-sm bg-blue-200 px-3 py-1.5 text-xs text-blue-900';
  return (
    <>
      <span className={box}>One</span>
      <span className={box}>Two</span>
      <span className={box}>Three</span>
    </>
  );
}

function SpacingBoxes({
  entry,
  gap,
  gapUnit,
  direction,
  mode,
  values,
}: {
  entry: InspectedExport | undefined;
  gap: string;
  /** Pixels in one unit of the gap prop. */
  gapUnit: number;
  direction: string;
  mode: 'row' | 'column';
  values: { row: string; column: string };
}) {
  const loaded = useLibraryModule(entry?.module);
  if (!entry) {
    return (
      <div style={{ display: 'flex', flexDirection: mode, gap: 12, alignItems: 'flex-start' }}>
        <Boxes />
      </div>
    );
  }
  if (loaded.error) throw loaded.error;
  if (!loaded.data) return <p className="text-xs text-muted-foreground">Loading…</p>;
  const Layout = (entry.kind === 'default' ? loaded.data.default : loaded.data[entry.name]) as
    | ComponentType<Record<string, unknown>>
    | undefined;
  if (!Layout) throw new Error(`${entry.name} is not exported at run time.`);
  const props = { [gap]: 12 / gapUnit, ...(direction ? { [direction]: values[mode] } : {}) };
  return (
    <Layout {...props}>
      <Boxes />
    </Layout>
  );
}

/** Three boxes spaced by the chosen layout component (or by plain flex when `entry` is undefined). */
export function SpacingPreview(props: Parameters<typeof SpacingBoxes>[0] & { reportId: string }) {
  const { reportId, ...rest } = props;
  return (
    <LibrarySample id={reportId} title={`Spacing preview, ${props.mode}`}>
      <SpacingBoxes {...rest} />
    </LibrarySample>
  );
}
