import { createMemoryStore, type ScreensStore } from '@screen-builder/screens-store';
import { validate } from '@screen-builder/spec';
import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { DesignSystemSourceProvider, designSystemQuery } from '../design-system-context.tsx';
import type { LoadedDesignSystem } from '../design-system-source.ts';
import { handleScreens } from '../dev-api.ts';
import { CanvasEnvContext } from '../editor/CanvasFrame.tsx';
import { Editor } from '../editor/Editor.tsx';
import { useEditorStore } from '../editor/EditorContext.tsx';
import type { EditorStore } from '../editor/editor-store.ts';
import { createQueryClient } from '../screens-queries.ts';
import { Workspace } from '../workspace.tsx';
import { testSource } from './design-systems.ts';
import { mantine } from './mantine.ts';

/** Adds the browser APIs Mantine uses and jsdom lacks. Safe to call more than once. */
export function installBrowserShims(): void {
  window.matchMedia ??= (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.scrollIntoView ??= () => {};
  // Radix Select and Popover check pointer capture, which jsdom lacks.
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.setPointerCapture ??= () => {};
  Element.prototype.releasePointerCapture ??= () => {};
  // Mantine's autosizing Textarea listens for font loading.
  if (!document.fonts) {
    Object.defineProperty(document, 'fonts', {
      value: { addEventListener() {}, removeEventListener() {} },
    });
  }
}

/** Options for {@link renderBuilder}. */
export interface RenderBuilderOptions {
  /** Saved screens to start with, as file contents by screen name. */
  readonly files?: Record<string, string>;
  /** Reuse a store, e.g. to render a fresh builder against screens saved by an earlier one. */
  readonly store?: ScreensStore;
  /**
   * The design systems that exist. The first is the one the builder starts with (it is already loaded),
   * and the others load when a screen needs them. Defaults to Mantine.
   */
  readonly designSystems?: readonly LoadedDesignSystem[];
  /** Design systems with a catalog but no component map registered. */
  readonly withoutMap?: readonly LoadedDesignSystem[];
  /**
   * The canvas's `env`. Tests use "test", which renders dropdowns in place; "default" renders them in
   * the portal target, as the browser does.
   */
  readonly env?: 'test' | 'default';
}

/** Saves the editor store of the screen now open, which changes when a screen of another design system opens. */
function StoreProbe({ onStore }: { onStore: (store: EditorStore) => void }) {
  onStore(useEditorStore());
  return null;
}

/**
 * What a rendered builder or live view runs against: saved screens behind a stubbed `fetch`, a design
 * system source, and a query client that already holds the given design systems.
 */
export function setUpBuilderEnvironment(options: RenderBuilderOptions) {
  installBrowserShims();
  const designSystems = options.designSystems ?? [mantine];
  const checks = (spec: unknown) => {
    const name = (spec as { designSystem?: { name: string; version: string } }).designSystem;
    const design = designSystems.find(
      ({ catalog }) =>
        catalog.designSystem.name === name?.name && catalog.designSystem.version === name?.version,
    );
    return design ? validate(spec, design.catalog) : [];
  };
  const store = options.store ?? createMemoryStore(options.files ?? {}, checks);

  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    const path = url.pathname.replace(/^\/api\/screens/, '');
    let body: unknown;
    if (typeof init?.body === 'string') {
      try {
        body = JSON.parse(init.body);
      } catch {
        body = undefined;
      }
    }
    const headers = new Headers(init?.headers);
    const response = await handleScreens(store, init?.method ?? 'GET', path, body, {
      ...(headers.has('if-match') && { ifMatch: headers.get('if-match') ?? '' }),
      createOnly: headers.get('if-none-match') === '*',
    });
    return new Response(JSON.stringify(response.body), { status: response.status });
  });
  vi.stubGlobal('confirm', () => true);

  const source = testSource(designSystems, options.withoutMap);
  const queryClient = createQueryClient();
  // The first design system is seeded, so it is there on the first render, as it is once the page has
  // loaded. The others load through the source when a screen needs them.
  const [first] = designSystems;
  if (first) queryClient.setQueryData(designSystemQuery(source, first.id).queryKey, first);

  return { store, source, queryClient };
}

/**
 * Renders the real builder in jsdom. `fetch` is routed to the dev API handler over an in-memory screens
 * store, so no server runs. Call `vi.unstubAllGlobals()` after each test (see Editor.test.tsx).
 */
export function renderBuilder(options: RenderBuilderOptions = {}) {
  const { store, source, queryClient } = setUpBuilderEnvironment(options);
  let editor: EditorStore | undefined;
  const user = userEvent.setup();
  const result = render(
    <CanvasEnvContext value={options.env ?? 'test'}>
      <QueryClientProvider client={queryClient}>
        <DesignSystemSourceProvider source={source}>
          <Workspace>
            <StoreProbe onStore={(current) => (editor = current)} />
            <Editor />
          </Workspace>
        </DesignSystemSourceProvider>
      </QueryClientProvider>
    </CanvasEnvContext>,
  );
  return {
    ...result,
    /** The saved screens. */
    store,
    /** The editor state of the screen open now. A screen of another design system gets a fresh one. */
    get editor(): EditorStore {
      if (!editor) throw new Error('The editor is not rendered');
      return editor;
    },
    user,
  };
}
