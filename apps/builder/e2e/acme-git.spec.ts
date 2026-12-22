import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  type AcmeRepo,
  type GitServer,
  gitServerAvailable,
  makeAcmeRepo,
  startGitServer,
} from '@screen-builder/adapter-generic/git-server';
import { E2E_ACME_GIT_DESIGN_SYSTEM, expectDrawnByAcme } from './e2e-design-system.ts';

/**
 * M11 (ADR 36 decision 4): the acme library added through the wizard from a git repository, then upgraded
 * to a newer tag on the edit page. The repository is served by a local `git http-backend` behind basic
 * authentication; the dev server's git signs in through a credential helper set in its environment
 * (playwright.config.ts), never with a password in the URL.
 */
const NAME = E2E_ACME_GIT_DESIGN_SYSTEM;
const ROOT = path.resolve(import.meta.dirname, '../../..');
const user = process.env.E2E_GIT_USER ?? '';
const password = process.env.E2E_GIT_PASSWORD ?? '';

test.describe.configure({ mode: 'serial' });
test.skip(!gitServerAvailable, 'git http-backend is not available');

let repo: AcmeRepo;
let server: GitServer;

test.beforeAll(async () => {
  repo = makeAcmeRepo('acme');
  server = await startGitServer({ root: repo.root, users: { [user]: password } });
});

test.afterAll(async () => {
  await server?.close();
  repo?.cleanup();
});

const readFile = (file: string) => JSON.parse(readFileSync(path.join(ROOT, file), 'utf8'));

test('adds acme from a git tag through the six steps, with no credential in the URL or in a file', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));

  await page.goto('/design-systems/new');

  // 1 Find: the repository, its tags, and v1.0.0
  await expect(page.getByRole('heading', { name: 'Find your library' })).toBeVisible();
  await page.getByRole('radio', { name: /Git repository/ }).check();
  await page.getByLabel('Design system name').fill(NAME);
  await page.getByLabel('Repository URL').fill(server.repo('acme'));
  await page.getByRole('button', { name: 'List versions' }).click();
  const version = page.getByLabel('Tag to clone', { exact: true });
  await expect(version.locator('option')).toHaveText(['Choose a tag', 'v1.1.0', 'v1.0.0']);
  await version.selectOption('v1.0.0');
  const next = page.getByRole('button', { name: 'Next', exact: true });
  await next.click();

  // 2 Theme
  await expect(page.getByRole('heading', { name: 'Theme and styles' })).toBeVisible();
  await expect(page.getByText('@acme/design-system/styles.css')).toBeVisible();
  await expect(page.getByText('One sample component rendered without errors.')).toBeVisible({
    timeout: 60_000,
  });
  await next.click();

  // 3 Pick
  await expect(page.getByRole('heading', { name: 'Pick components' })).toBeVisible();
  await next.click();

  // 4 Props: confirm the three Card parts, as for the folder source
  await expect(page.getByRole('heading', { name: 'Props', exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Card\b/ }).click();
  for (const part of ['Header', 'Body', 'Footer']) {
    await page.getByRole('button', { name: `Confirm Card.${part} as a part of Card` }).click();
  }
  await next.click();

  // 5 Spacing
  await expect(page.getByRole('heading', { name: 'Spacing' })).toBeVisible();
  await next.click();

  // 6 Check and save
  await expect(page.getByRole('heading', { name: 'Check and save' })).toBeVisible();
  await expect(page.getByText(/\d+ of \d+ checks pass/)).toBeVisible({ timeout: 120_000 });
  const save = page.getByRole('button', { name: 'Save design system' });
  await expect(save).toBeEnabled({ timeout: 120_000 });
  await save.click();
  await expect(page.getByText(/Restart the MCP server/)).toBeVisible({ timeout: 180_000 });

  const folder = `design-systems/${NAME}`;
  const file = readFile(`${folder}/design-system.json`);
  expect(file.source).toEqual({
    kind: 'git',
    url: server.repo('acme'),
    ref: 'v1.0.0',
    commit: repo.commits['v1.0.0'],
  });
  // The same description as the folder source's, apart from where the library comes from
  const committed = readFile('design-systems/acme/design-system.json');
  expect({ ...file, source: undefined }).toEqual({ ...committed, source: undefined });
  expect(readFile(`${folder}/package.json`).dependencies['@acme/design-system']).toBe(
    `link:../../.screen-builder/sources/${NAME}`,
  );
  expect(existsSync(path.join(ROOT, `.screen-builder/sources/${NAME}/dist/index.js`))).toBe(true);
  const catalogs = readdirSync(path.join(ROOT, 'catalogs')).filter((id) =>
    id.startsWith(`${NAME}@`),
  );
  expect(catalogs).toEqual([`${NAME}@1.0.0-${repo.commits['v1.0.0'].slice(0, 8)}`]);

  for (const written of [`${folder}/design-system.json`, `${folder}/package.json`]) {
    expect(readFileSync(path.join(ROOT, written), 'utf8')).not.toContain(password);
  }
  expect(server.log.join('\n')).not.toContain(password);
  expect(problems).toEqual([]);

  // The list says where it comes from
  await page.goto('/design-systems');
  await expect(page.getByText(`git: 127.0.0.1:${server.port}/acme@v1.0.0`)).toBeVisible();
});

test('upgrades to v1.1.0 on the edit page: the diff first, the catalog only when accepted', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const first = `1.0.0-${repo.commits['v1.0.0'].slice(0, 8)}`;
  await expectDrawnByAcme(page, NAME, first, '1.0.0');
  await page.goto(`/design-systems/${NAME}`);
  const about = page.getByLabel('About this design system');
  await expect(about.getByText(server.repo('acme'))).toBeVisible();
  await expect(about.getByText(repo.commits['v1.0.0'])).toBeVisible();

  await page.getByRole('button', { name: 'Check for newer tags' }).click();
  await expect(page.getByLabel('Tag', { exact: true }).locator('option')).toHaveText(['v1.1.0']);
  await page.getByRole('button', { name: 'Clone and compare' }).click();

  await expect(page.getByRole('heading', { name: /Changed components/ })).toBeVisible({
    timeout: 120_000,
  });
  await expect(page.getByText('Badge', { exact: true })).toBeVisible();
  await expect(page.getByText(/brand/).first()).toBeVisible();
  // Nothing was written yet: the saved file still says v1.0.0
  expect(readFile(`design-systems/${NAME}/design-system.json`).source.ref).toBe('v1.0.0');

  await page.getByRole('button', { name: 'Write new catalog' }).click();
  // Saving runs pnpm install, after which Vite may reload the page and drop the "Written" message (the
  // request still finishes on the server), so wait for the files instead
  const newCatalog = `${NAME}@1.1.0-${repo.commits['v1.1.0'].slice(0, 8)}`;
  await expect
    .poll(() => existsSync(path.join(ROOT, 'catalogs', newCatalog, 'catalog.json')), {
      timeout: 180_000,
    })
    .toBe(true);
  expect(readFile(`design-systems/${NAME}/design-system.json`).source).toEqual({
    kind: 'git',
    url: server.repo('acme'),
    ref: 'v1.1.0',
    commit: repo.commits['v1.1.0'],
  });
  const catalogs = readdirSync(path.join(ROOT, 'catalogs')).filter((id) =>
    id.startsWith(`${NAME}@`),
  );
  expect(catalogs.sort()).toEqual(
    [
      `${NAME}@1.0.0-${repo.commits['v1.0.0'].slice(0, 8)}`,
      `${NAME}@1.1.0-${repo.commits['v1.1.0'].slice(0, 8)}`,
    ].sort(),
  );
  expect(existsSync(path.join(ROOT, `.screen-builder/sources/${NAME}.next`))).toBe(false);
  await page.goto(`/design-systems/${NAME}`);
  await expect(
    page.getByLabel('About this design system').getByText('Library changed'),
  ).toHaveCount(0);
  await expectDrawnByAcme(page, NAME, newCatalog.slice(NAME.length + 1), '1.1.0');
});

test('shows why access failed when the user is revoked, and changes nothing', async ({ page }) => {
  test.setTimeout(120_000);
  const before = readFileSync(path.join(ROOT, `design-systems/${NAME}/design-system.json`), 'utf8');
  server.setUsers({});
  try {
    await page.goto(`/design-systems/${NAME}`);
    await page.getByRole('button', { name: 'Check for newer tags' }).click();
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('The host refused your credentials');
    await expect(alert).toContainText('keep working');
    await expect(page.getByRole('button', { name: 'Clone and compare' })).toHaveCount(0);
  } finally {
    server.setUsers({ [user]: password });
  }
  expect(readFileSync(path.join(ROOT, `design-systems/${NAME}/design-system.json`), 'utf8')).toBe(
    before,
  );
  // Everything added earlier still lists and reads from the clone that is there
  await page.goto('/design-systems');
  await expect(page.getByText(`git: 127.0.0.1:${server.port}/acme@v1.1.0`)).toBeVisible();
});
