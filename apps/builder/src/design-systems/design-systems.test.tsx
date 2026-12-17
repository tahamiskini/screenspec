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

/** A route answer that fails: `failing(422, { code, message })`. */
class Failing {
  readonly status: number;
  readonly body: unknown;
  constructor(status: number, body: unknown) {
    this.status = status;
    this.body = body;
  }
}
const failing = (status: number, body: unknown) => new Failing(status, body);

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
    if (answer instanceof Failing) {
      return new Response(JSON.stringify(answer.body), { status: answer.status });
    }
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

  it('shows a git source as git: host/owner/repo@tag', async () => {
    stubApi({
      'GET /': [
        {
          name: 'hub',
          builtIn: false,
          source: {
            kind: 'git',
            repository: 'github.com/acme-team/ui',
            url: 'https://github.com/acme-team/ui.git',
            ref: 'v1.2.0',
            commit: 'a'.repeat(40),
          },
          catalogVersion: '1.2.0-aaaaaaaa',
          installedVersion: '1.2.0-aaaaaaaa',
          components: 5,
          changed: false,
          status: 'current',
        },
      ],
    });
    renderPage(<DesignSystemsPage />);
    expect(await screen.findByText('git: github.com/acme-team/ui@v1.2.0')).toBeTruthy();
    expect(screen.getByText('git · 1.2.0-aaaaaaaa')).toBeTruthy();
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
            dropInheritedFrom: [],
            keepInherited: [],
            dropMatching: ['on*'],
          },
          overrides: { Button: { dropProps: ['variant'] } },
        },
        theme: { provider: { import: { name: 'ThemeProvider' } }, css: ['kite-ui/styles.css'] },
        spacing: { kind: 'flex' },
      },
    });
  });
});

describe('the wizard with a git repository', () => {
  const URL = 'https://github.com/acme-team/ui.git';
  const COMMIT = 'c'.repeat(40);
  const CLONED = {
    ...LINK,
    folder: '/repo/.screen-builder/sources/hub',
    sourcePath: '../../.screen-builder/sources/hub',
    catalogVersion: '0.1.0-cccccccc',
    commit: COMMIT,
    staged: false,
    git: { url: URL, ref: 'v1.0.0', commit: COMMIT },
    install: { ok: true, lines: [] },
  };

  async function fillGit(user: ReturnType<typeof renderPage>) {
    await user.click(screen.getByRole('radio', { name: /Git repository/ }));
    await user.type(screen.getByLabelText('Design system name'), 'hub');
    await user.type(screen.getByLabelText('Repository URL'), URL);
    await user.click(screen.getByRole('button', { name: 'List versions' }));
  }

  it('lists the tags, clones the one picked, and builds a git source', async () => {
    const calls = stubApi({
      'POST /git/tags': { tags: ['v1.1.0', 'v1.0.0'] },
      'POST /git/clone': CLONED,
      'POST /inspect': INSPECTION,
      'POST /check': { results: [], failed: false },
    });
    const user = renderPage(<WizardPage />);
    await fillGit(user);

    const tag = await screen.findByLabelText('Tag to clone');
    expect(
      within(tag)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Choose a tag', 'v1.1.0', 'v1.0.0']);
    const next = screen.getByRole('button', { name: 'Next' });
    expect((next as HTMLButtonElement).disabled).toBe(true);
    await user.selectOptions(tag, 'v1.0.0');
    await user.click(next);
    await screen.findByRole('heading', { name: 'Theme and styles' });
    expect(calls.map((call) => call.path)).toEqual(['/git/tags', '/git/clone', '/inspect']);
    expect(calls[1]?.body).toEqual({ name: 'hub', url: URL, tag: 'v1.0.0' });
    expect(calls[2]?.body).toEqual({ name: 'hub', path: '/repo/.screen-builder/sources/hub' });

    for (let step = 0; step < 4; step++) {
      await user.click(screen.getByRole('button', { name: 'Next' }));
    }
    await screen.findByRole('heading', { name: 'Check and save' });
    await waitFor(() => expect(calls.some((call) => call.path === '/check')).toBe(true));
    const checked = calls.find((call) => call.path === '/check')?.body as {
      file: { source: unknown };
    };
    expect(checked.file.source).toEqual({ kind: 'git', url: URL, ref: 'v1.0.0', commit: COMMIT });
  });

  it.each([
    [
      'git_no_credentials',
      'Git has no credentials for this host',
      'git has no credentials for this host: sign in',
    ],
    ['git_refused', 'The host refused your credentials', 'The host refused the credentials'],
    [
      'git_not_found',
      'Repository not found',
      "Repository not found, or you don't have access to it.",
    ],
    ['git_network', 'The host could not be reached', 'Could not reach the git host'],
  ])('shows why listing versions failed: %s', async (code, title, message) => {
    stubApi({ 'POST /git/tags': failing(422, { code, message }) });
    const user = renderPage(<WizardPage />);
    await fillGit(user);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(title);
    expect(alert.textContent).toContain(message);
    expect(screen.queryByLabelText('Tag to clone')).toBeNull();
  });

  it('shows why cloning failed, and stays on the first step', async () => {
    stubApi({
      'POST /git/tags': { tags: ['v1.0.0'] },
      'POST /git/clone': failing(422, {
        code: 'git_unknown_ref',
        message: 'That tag does not exist in the repository.',
      }),
    });
    const user = renderPage(<WizardPage />);
    await fillGit(user);
    await user.selectOptions(await screen.findByLabelText('Tag to clone'), 'v1.0.0');
    await user.click(screen.getByRole('button', { name: 'Clone and read' }));
    expect((await screen.findByRole('alert')).textContent).toContain('That tag does not exist');
    expect(screen.getByRole('heading', { name: 'Find your library' })).toBeTruthy();
  });
});

describe('the edit page of a git source', () => {
  const URL = 'https://github.com/acme-team/ui.git';
  const OLD = 'a'.repeat(40);
  const NEW = 'b'.repeat(40);
  const detail = {
    name: 'hub',
    file: {
      source: { kind: 'git', url: URL, ref: 'v1.0.0', commit: OLD },
      components: [{}, {}],
    },
    packageName: 'ui-lib',
    hasFrame: false,
    hasAdapter: false,
    installedVersion: '1.0.0-aaaaaaaa',
    catalogVersion: '1.0.0-aaaaaaaa',
    status: 'current',
  } as unknown as DesignSystemDetail;
  const next = { ...detail.file, source: { kind: 'git', url: URL, ref: 'v1.1.0', commit: NEW } };
  const clone = {
    ...LINK,
    folder: '/repo/.screen-builder/sources/hub.next',
    commit: NEW,
    staged: true,
    git: { url: URL, ref: 'v1.1.0', commit: NEW },
    install: { ok: true, lines: [] },
  };
  const diff = {
    before: 'hub@1.0.0-aaaaaaaa',
    after: 'hub@1.1.0-bbbbbbbb',
    report: {
      diff: { from: 'a', to: 'b', added: [], removed: [], changed: [] },
      unaffected: [],
      broken: [],
      skipped: [],
    },
    lines: [],
  } as unknown as DiffResponse;

  it('shows the url, tag and commit', async () => {
    stubApi({ 'GET /': [], 'GET /hub': detail });
    renderPage(<EditPage name="hub" />);
    const about = await screen.findByLabelText('About this design system');
    expect(within(about).getByText(URL)).toBeTruthy();
    expect(within(about).getByText('v1.0.0')).toBeTruthy();
    expect(within(about).getByText(OLD)).toBeTruthy();
  });

  it('upgrades: newer tags, a clone beside the old one, the report, and the write only when accepted', async () => {
    const calls = stubApi({
      'GET /': [],
      'GET /hub': detail,
      'POST /git/tags': { tags: ['v1.1.0', 'v1.0.0'] },
      'POST /git/clone': clone,
      'POST /hub/diff': diff,
      'PUT /hub': { ...SAVED, catalogId: 'hub@1.1.0-bbbbbbbb' },
    });
    const user = renderPage(<EditPage name="hub" />);
    await user.click(await screen.findByRole('button', { name: 'Check for newer tags' }));
    const tag = await screen.findByLabelText('Tag');
    expect(
      within(tag)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['v1.1.0']);
    await user.click(screen.getByRole('button', { name: 'Clone and compare' }));
    await screen.findByText(/Writing the catalog again changes/);
    expect(calls.find((call) => call.path === '/git/clone')?.body).toEqual({
      name: 'hub',
      url: URL,
      tag: 'v1.1.0',
    });
    expect(calls.find((call) => call.path === '/hub/diff')?.body).toEqual({ file: next });
    expect(calls.find((call) => call.method === 'PUT')).toBeUndefined();

    await user.click(screen.getByRole('button', { name: 'Write new catalog' }));
    await screen.findByText(/Restart the MCP server/);
    expect(calls.find((call) => call.method === 'PUT')?.body).toEqual({ file: next });
  });

  it('shows why access failed, and says nothing was changed', async () => {
    const calls = stubApi({
      'GET /': [],
      'GET /hub': detail,
      'POST /git/tags': failing(422, {
        code: 'git_refused',
        message: 'The host refused the credentials git has for it.',
      }),
    });
    const user = renderPage(<EditPage name="hub" />);
    await user.click(await screen.findByRole('button', { name: 'Check for newer tags' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('The host refused your credentials');
    expect(alert.textContent).toContain('keep working');
    expect(screen.queryByRole('button', { name: 'Clone and compare' })).toBeNull();
    expect(calls.some((call) => call.method === 'PUT')).toBe(false);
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
