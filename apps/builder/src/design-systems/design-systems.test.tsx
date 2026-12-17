// @vitest-environment jsdom
import type { ComponentDef, PropDef } from '@screen-builder/catalog';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DesignSystemSourceProvider } from '../design-system-context.tsx';
import type {
  DesignSystemDetail,
  DesignSystemSummary,
  DiffResponse,
  InspectedExport,
  InspectResponse,
  LinkResponse,
  SaveResponse,
} from '../design-systems-api.ts';
import { createQueryClient } from '../screens-queries.ts';
import { testSource } from '../testing/design-systems.ts';
import { mantine } from '../testing/mantine.ts';
import { installBrowserShims } from '../testing/render-builder.tsx';
import { DesignSystemsPage } from './DesignSystemsPage.tsx';
import { EditPage } from './EditPage.tsx';
import { type LibraryLoader, LibraryLoaderProvider } from './preview.tsx';
import { WizardPage } from './WizardPage.tsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

beforeEach(() => installBrowserShims());

const ORIGIN = { declaredIn: 'Own', inherited: false } as const;

function def(
  name: string,
  props: Record<string, Partial<PropDef> & Pick<PropDef, 'type'>>,
): ComponentDef {
  return {
    name,
    props: Object.fromEntries(
      Object.entries(props).map(([key, prop]) => [
        key,
        { required: false, origin: ORIGIN, ...prop },
      ]),
    ),
    slots: {},
    examples: [],
    origin: { file: 'x.ts' },
  } as unknown as ComponentDef;
}

function exportOf(
  name: string,
  module: string,
  extra: Partial<InspectedExport> = {},
): InspectedExport {
  return {
    name,
    module,
    kind: 'named',
    valueKind: 'component',
    propsRead: true,
    statics: [],
    ...extra,
  };
}

const LINK: LinkResponse = {
  packageName: 'kite-ui',
  version: '0.1.0',
  catalogVersion: '0.1.0-1a2b3c4d',
  folder: '/lib/kite-ui',
  sourcePath: '../../fixtures/kite-ui',
  exportKeys: ['.', './avatar', './styles.css'],
  moduleFiles: {},
  typesEntry: 'src/index.ts',
  hasStorybook: false,
};

const INSPECTION: InspectResponse = {
  packageName: 'kite-ui',
  version: '0.1.0',
  catalogVersion: '0.1.0-1a2b3c4d',
  exports: [
    exportOf('Button', 'kite-ui', {
      def: def('Button', {
        children: { type: { kind: 'node' } },
        variant: { type: { kind: 'enum', values: ['solid', 'outline'], open: false } },
        onClick: {
          type: { kind: 'opaque', reason: 'callback', tsType: '() => void' },
          origin: { declaredIn: 'DOMAttributes', inherited: true },
        },
      }),
    }),
    exportOf('Avatar', 'kite-ui/avatar', {
      kind: 'default',
      def: def('Avatar', { name: { type: { kind: 'string' }, required: true } }),
    }),
    exportOf('Card', 'kite-ui', { def: def('Card', {}), statics: ['Section'] }),
    exportOf('useKite', 'kite-ui', { valueKind: 'function', propsRead: false }),
  ],
  providers: [
    {
      name: 'ThemeProvider',
      kind: 'component',
      rank: 0,
      reason: 'a theme provider',
      module: 'kite-ui',
      importKind: 'named',
    },
  ],
  cssFiles: ['kite-ui/styles.css'],
  problems: [],
  skippedEntries: [],
};

const SAVED: SaveResponse = {
  catalogId: 'kite2@0.1.0-1a2b3c4d',
  created: true,
  results: [],
  failed: false,
  install: { ok: true, lines: ['Done in 1s'] },
  restartNeeded: true,
};

/** Components the preview "imports": plain elements, so the frame has something to draw. */
function Avatar({ name }: { name?: string }) {
  return <i>{name}</i>;
}
function Button({ children }: { children?: ReactNode }) {
  return <button type="button">{children}</button>;
}
function Card() {
  return <div />;
}
function ThemeProvider({ children }: { children?: ReactNode }) {
  return <div>{children}</div>;
}

const loader: LibraryLoader = {
  module: async () => ({ default: Avatar, Button, Card, ThemeProvider }),
  css: async () => '',
};

interface Call {
  readonly method: string;
  readonly path: string;
  readonly body: unknown;
}

/** Stubs `fetch` for `/api/design-systems`: `routes` answer by `METHOD /path`; every call is recorded. */
function stubApi(routes: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    const path = String(input).replace('/api/design-systems', '') || '/';
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    calls.push({ method, path, body });
    expect(
      method === 'GET' || new Headers(init?.headers).get('content-type') === 'application/json',
    ).toBe(true);
    const answer = routes[`${method} ${path}`];
    return new Response(JSON.stringify(answer ?? { code: 'not_found', message: 'No such route' }), {
      status: answer === undefined ? 404 : 200,
    });
  });
  return calls;
}

function renderPage(page: ReactNode) {
  const source = testSource([mantine]);
  render(
    <QueryClientProvider client={createQueryClient()}>
      <DesignSystemSourceProvider source={source}>
        <LibraryLoaderProvider value={loader}>{page}</LibraryLoaderProvider>
      </DesignSystemSourceProvider>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

describe('the design systems list', () => {
  const summaries: DesignSystemSummary[] = [
    {
      name: 'mantine',
      builtIn: true,
      source: { kind: 'catalog', label: 'npm:@mantine/core' },
      catalogVersion: '9.9.0',
      components: 16,
      changed: false,
      status: 'current',
    },
    {
      name: 'kite',
      builtIn: false,
      source: { kind: 'folder', path: '../kite-ui' },
      catalogVersion: '0.1.0-1a2b3c4d',
      installedVersion: '0.1.1-ffff0000',
      components: 3,
      changed: true,
      status: 'changed',
    },
  ];
  const detail = {
    name: 'kite',
    file: { source: { kind: 'folder', path: '../kite-ui' } },
  } as unknown as DesignSystemDetail;

  it('shows each design system; built-in ones are read-only, changed folders offer Refresh and Edit', async () => {
    stubApi({ 'GET /': summaries, 'GET /kite': detail });
    renderPage(<DesignSystemsPage />);

    const rows = await screen.findAllByRole('row');
    const mantineRow = rows.find((row) => within(row).queryByText('Built in'));
    expect(mantineRow).toBeDefined();
    expect(within(mantineRow as HTMLElement).queryByRole('link', { name: 'Edit' })).toBeNull();
    expect(within(mantineRow as HTMLElement).getByText('Read-only')).toBeTruthy();

    const kiteRow = rows.find((row) => within(row).queryByText('kite')) as HTMLElement;
    expect(within(kiteRow).getByText('0.1.1-ffff0000')).toBeTruthy();
    expect(within(kiteRow).getByRole('link', { name: 'Edit' }).getAttribute('href')).toBe(
      '/design-systems/kite',
    );
    expect(screen.getByRole('link', { name: 'Add design system' }).getAttribute('href')).toBe(
      '/design-systems/new',
    );
  });

  it('refreshes with the saved file', async () => {
    const calls = stubApi({ 'GET /': summaries, 'GET /kite': detail, 'PUT /kite': SAVED });
    const user = renderPage(<DesignSystemsPage />);
    const refresh = await screen.findByRole('button', { name: 'Refresh' });
    await waitFor(() => expect((refresh as HTMLButtonElement).disabled).toBe(false));
    await user.click(refresh);
    await waitFor(() =>
      expect(calls.find((call) => call.method === 'PUT')?.body).toEqual({ file: detail.file }),
    );
  });

  it('says so when the list cannot be read', async () => {
    stubApi({});
    renderPage(<DesignSystemsPage />);
    expect((await screen.findByRole('alert')).textContent).toBe('No such route');
  });
});

describe('the wizard', () => {
  it('goes through the six steps and saves the file it built', async () => {
    const calls = stubApi({
      'POST /link': LINK,
      'POST /inspect': INSPECTION,
      'POST /check': {
        results: [
          { stage: 'discovery', status: 'pass', message: '3 chosen' },
          { stage: 'types', component: 'Button', status: 'pass', message: 'Props read' },
        ],
        failed: false,
      },
      'PUT /kite2': SAVED,
    });
    const user = renderPage(<WizardPage />);
    const next = () => user.click(screen.getByRole('button', { name: 'Next' }));

    // 1 Find
    const nextButton = screen.getByRole('button', { name: 'Next' });
    expect((nextButton as HTMLButtonElement).disabled).toBe(true);
    await user.type(screen.getByLabelText('Design system name'), 'Kite2');
    expect(screen.getByLabelText('Design system name').getAttribute('aria-invalid')).toBe('true');
    await user.clear(screen.getByLabelText('Design system name'));
    await user.type(screen.getByLabelText('Design system name'), 'kite2');
    await user.type(screen.getByLabelText('Library folder'), 'fixtures/kite-ui');
    expect(screen.getByRole('radio', { name: /npm package/ })).toHaveProperty('disabled', true);
    await next();
    await screen.findByRole('heading', { name: 'Theme and styles' });
    expect(calls.map((call) => call.path)).toEqual(['/link', '/inspect']);
    expect(calls[0]?.body).toEqual({ name: 'kite2', path: 'fixtures/kite-ui' });

    // 2 Theme: the suggested provider is chosen, and the sample draws
    expect(screen.getByRole('radio', { name: /ThemeProvider/ })).toHaveProperty('checked', true);
    await screen.findByText('One sample component rendered without errors.');
    await next();

    // 3 Pick: three components, all drawn
    await screen.findByRole('heading', { name: 'Pick components' });
    expect(screen.getByText('3 of 3 selected')).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: /useKite/ })).toBeNull();
    await waitFor(() =>
      expect(
        screen.getAllByText('renders').every((badge) => badge.closest('[data-met="true"]')),
      ).toBe(true),
    );
    await next();

    // 4 Props: switch the variant off and confirm the part
    await screen.findByRole('heading', { name: 'Props' });
    await user.click(screen.getByRole('switch', { name: 'Designers can set variant' }));
    await user.click(screen.getByRole('button', { name: /^Card/ }));
    await user.click(
      screen.getByRole('button', { name: 'Confirm Card.Section as a part of Card' }),
    );
    await next();

    // 5 Spacing: no layout component in the library, so flex
    await screen.findByRole('heading', { name: 'Spacing' });
    expect(screen.getByRole('radio', { name: /Plain CSS flex/ })).toHaveProperty('checked', true);
    await next();

    // 6 Check and save
    await screen.findByText('5 of 5 checks pass');
    await waitFor(() => expect(calls.some((call) => call.path === '/check')).toBe(true));
    const save = screen.getByRole('button', { name: 'Save design system' });
    await waitFor(() => expect((save as HTMLButtonElement).disabled).toBe(false));
    await user.click(save);

    await screen.findByText(/Restart the MCP server/);
    expect(screen.getByText(/Reload the builder to use it/)).toBeTruthy();
    const put = calls.find((call) => call.method === 'PUT');
    expect(put?.path).toBe('/kite2');
    expect(put?.body).toEqual({
      file: {
        source: { kind: 'folder', path: '../../fixtures/kite-ui' },
        components: [
          {
            name: 'Button',
            import: { name: 'Button' },
            category: 'Inputs',
            inline: true,
            preview: { text: 'Button' },
          },
          {
            name: 'Avatar',
            import: { from: 'kite-ui/avatar', name: 'Avatar', kind: 'default' },
            category: 'Data display',
            inline: true,
          },
          { name: 'Card', import: { name: 'Card' }, category: 'Layout', parts: ['CardSection'] },
          { name: 'CardSection', import: { name: 'Card', member: 'Section' }, preview: false },
        ],
        curation: {
          props: {
            dropInheritedFrom: ['DOMAttributes'],
            keepInherited: [],
            dropMatching: ['data-*', 'aria-*', 'on*'],
          },
          overrides: { Button: { dropProps: ['variant'] } },
        },
        theme: { provider: { import: { name: 'ThemeProvider' } }, css: ['kite-ui/styles.css'] },
        spacing: { kind: 'flex' },
      },
    });
  });
});

describe('the edit and refresh page', () => {
  const detail = {
    name: 'kite',
    file: { source: { kind: 'folder', path: '../kite-ui' }, components: [{}, {}, {}] },
    packageName: 'kite-ui',
    hasFrame: true,
    hasAdapter: false,
    installedVersion: '0.1.1-ffff0000',
    catalogVersion: '0.1.0-1a2b3c4d',
    status: 'changed',
  } as unknown as DesignSystemDetail;

  const diff: DiffResponse = {
    before: 'kite@0.1.0-1a2b3c4d',
    after: 'kite@0.1.1-ffff0000',
    report: {
      diff: {
        from: 'kite@0.1.0-1a2b3c4d',
        to: 'kite@0.1.1-ffff0000',
        added: ['Badge'],
        removed: ['Avatar'],
        changed: [
          {
            name: 'Button',
            changes: [{ kind: 'prop-removed', prop: 'variant' }],
          },
        ],
      },
      unaffected: [],
      broken: [
        {
          name: 'profile',
          issues: [
            {
              code: 'unknown-component',
              path: 'regions.main[0]',
              message: 'Avatar is not in the catalog',
            },
          ],
        },
      ],
      skipped: [],
    },
    lines: [],
  } as unknown as DiffResponse;

  it('shows the versions and says a frame.tsx overrides the theme', async () => {
    stubApi({ 'GET /': [], 'GET /kite': detail });
    renderPage(<EditPage name="kite" />);
    const about = await screen.findByLabelText('About this design system');
    expect(within(about).getByText('0.1.1-ffff0000')).toBeTruthy();
    expect(within(about).getByText('0.1.0-1a2b3c4d')).toBeTruthy();
    expect(within(about).getByText(/overridden by frame\.tsx/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Edit in the wizard' })).toBeNull();
  });

  it('shows the report before writing, and writes the saved file only when accepted', async () => {
    const calls = stubApi({
      'GET /': [],
      'GET /kite': detail,
      'POST /kite/diff': diff,
      'PUT /kite': SAVED,
    });
    const user = renderPage(<EditPage name="kite" />);
    await user.click(await screen.findByRole('button', { name: 'Refresh' }));

    await screen.findByRole('heading', { name: /Removed components/ });
    expect(screen.getByText('Avatar').closest('li')?.className).toContain('text-danger');
    expect(screen.getByText('Badge')).toBeTruthy();
    expect(screen.getByText('profile').className).toContain('text-danger');
    expect(screen.getByText(/The old catalog/)).toBeTruthy();
    expect(calls.find((call) => call.method === 'PUT')).toBeUndefined();
    expect(calls.find((call) => call.path === '/kite/diff')?.body).toEqual({});

    await user.click(screen.getByRole('button', { name: 'Write new catalog' }));
    await screen.findByText(/Restart the MCP server/);
    expect(calls.find((call) => call.method === 'PUT')?.body).toEqual({ file: detail.file });
  });

  it('shows a diff failure and offers no write', async () => {
    stubApi({ 'GET /': [], 'GET /kite': detail });
    const user = renderPage(<EditPage name="kite" />);
    await user.click(await screen.findByRole('button', { name: 'Refresh' }));
    expect((await screen.findByRole('alert')).textContent).toBe('No such route');
    expect(screen.queryByRole('button', { name: 'Write new catalog' })).toBeNull();
  });

  it('says a built-in design system is read-only', async () => {
    stubApi({
      'GET /': [
        {
          name: 'mantine',
          builtIn: true,
          source: { kind: 'catalog', label: 'npm:@mantine/core' },
          components: 16,
          changed: false,
          status: 'current',
        },
      ],
    });
    renderPage(<EditPage name="mantine" />);
    await screen.findByText('Built in, read-only', { selector: 'p' });
    expect(screen.queryByRole('button', { name: 'Refresh' })).toBeNull();
  });
});
