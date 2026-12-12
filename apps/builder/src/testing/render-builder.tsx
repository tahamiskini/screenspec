import { createMemoryStore, type ScreensStore } from '@screen-builder/screens-store';
import { validate } from '@screen-builder/spec';
import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { catalog, emptySpec } from '../catalog.ts';
import { handleScreens } from '../dev-api.ts';
import { CanvasEnvContext } from '../editor/CanvasFrame.tsx';
import { Editor } from '../editor/Editor.tsx';
import { EditorProvider } from '../editor/EditorContext.tsx';
import { createEditorStore } from '../editor/editor-store.ts';
import { createQueryClient } from '../screens-queries.ts';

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
   * The canvas's Mantine `env`. Tests use "test", which renders dropdowns in place; "default" renders
   * them in the portal target, as the browser does.
   */
  readonly mantineEnv?: 'test' | 'default';
}

/**
 * Renders the real builder in jsdom. `fetch` is routed to the dev API handler over an in-memory screens
 * store, so no server runs. Call `vi.unstubAllGlobals()` after each test (see Editor.test.tsx).
 */
export function renderBuilder(options: RenderBuilderOptions = {}) {
  installBrowserShims();
  const store =
    options.store ?? createMemoryStore(options.files ?? {}, (spec) => validate(spec, catalog));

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
    const response = await handleScreens(store, init?.method ?? 'GET', path, body);
    return new Response(JSON.stringify(response.body), { status: response.status });
  });
  vi.stubGlobal('confirm', () => true);

  const editor = createEditorStore(emptySpec(), { validate: (spec) => validate(spec, catalog) });
  const user = userEvent.setup();
  const result = render(
    <CanvasEnvContext value={options.mantineEnv ?? 'test'}>
      <QueryClientProvider client={createQueryClient()}>
        <EditorProvider store={editor}>
          <Editor />
        </EditorProvider>
      </QueryClientProvider>
    </CanvasEnvContext>,
  );
  /** `store` is the saved screens; `editor` is the editor state. */
  return { ...result, store, editor, user };
}
