import {
  existsSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  ACME_NEW_TONE,
  ACME_TOO_NEW,
  type NpmRegistry,
  publishAcme,
  startNpmRegistry,
  writeNpmrc,
} from '@screen-builder/adapter-generic/npm-registry';
import { createFileStore } from '@screen-builder/screens-store';
import {
  captureDesign,
  captureUrl,
  compareImages,
  openBrowser,
  WIDTHS,
} from '@screen-builder/screenshot';
import { build, preview } from 'vite';
import {
  cleanUpE2eDesignSystem,
  E2E_ACME_NPM_DESIGN_SYSTEM,
  expectDrawnByAcme,
} from './e2e-design-system.ts';

/**
 * M10 (ADR 36 decisions 3 and 5): the acme library added through the wizard from a private registry that
 * needs a login, checked against the hand-written app built from the installed copy, upgraded, and then
 * refused once the user is revoked. The registry is on 127.0.0.1; only the `@acme` scope points to it, in a
 * temporary user `.npmrc` the dev server's pnpm reads (playwright.config.ts).
 */
const NAME = E2E_ACME_NPM_DESIGN_SYSTEM;
const PACKAGE = '@acme/design-system';
const ROOT = path.resolve(import.meta.dirname, '../../..');
const FOLDER = path.join(ROOT, 'design-systems', NAME);
const LINK = path.join(FOLDER, 'node_modules', PACKAGE);

test.describe.configure({ mode: 'serial' });

let registry: NpmRegistry;
let user = '';
let token = '';
/** The workspace's own files as they were: the run must leave the workspace file alone. */
const workspaceFile = () => readFileSync(path.join(ROOT, 'pnpm-workspace.yaml'), 'utf8');
let workspaceBefore = '';

test.beforeAll(async () => {
  const home = process.env.E2E_NPM_HOME;
  if (!home) throw new Error('E2E_NPM_HOME is not set; run the test with `pnpm e2e`.');
  workspaceBefore = workspaceFile();
  registry = await startNpmRegistry();
  await publishAcme(registry);
  ({ user, token } = await registry.addUser());
  writeNpmrc(home, registry, token);
});

// Not left to global-teardown: while the lockfile names a registry that is gone, pnpm can't install anything
// for the specs that run after this one
test.afterAll(async () => {
  writeFileSync(path.join(process.env.E2E_NPM_HOME ?? '', '.npmrc'), '');
  cleanUpE2eDesignSystem([NAME]);
  await registry?.close();
});

const read = (file: string) => readFileSync(path.join(ROOT, file), 'utf8');
const readJson = (file: string) => JSON.parse(read(file));
const catalogs = () =>
  readdirSync(path.join(ROOT, 'catalogs'))
    .filter((id) => id.startsWith(`${NAME}@`))
    .sort();

/** No file the run wrote holds the token, and neither does what the registry logged. */
function expectNoToken() {
  const written = [
    `design-systems/${NAME}/design-system.json`,
    `design-systems/${NAME}/package.json`,
    'pnpm-lock.yaml',
    'pnpm-workspace.yaml',
    ...catalogs().flatMap((id) =>
      readdirSync(path.join(ROOT, 'catalogs', id)).map((file) => `catalogs/${id}/${file}`),
    ),
  ];
  for (const text of [...written.map(read), registry.log.join('\n')]) {
    expect(text).not.toContain(token.slice(0, 8));
  }
}

test('adds acme from the private registry through the six steps, refusing the too-new version', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));

  await page.goto('/design-systems/new');

  // 1 Find: the versions, the newest one too new to pick
  await expect(page.getByRole('heading', { name: 'Find your library' })).toBeVisible();
  await page.getByRole('radio', { name: /npm package/ }).check();
  await page.getByLabel('Design system name').fill(NAME);
  await page.getByLabel('Package name').fill(PACKAGE);
  await page.getByRole('button', { name: 'List versions' }).click();
  const version = page.getByLabel('Version to install');
  const tooNew = version.locator(`option[value="${ACME_TOO_NEW}"]`);
  await expect(tooNew).toContainText('too new to install');
  await expect(tooNew).toBeDisabled();
  await version.selectOption('1.0.0');
  await page.getByRole('button', { name: 'Install and read' }).click();
  const next = page.getByRole('button', { name: 'Next', exact: true });
  await expect(next).toBeEnabled({ timeout: 180_000 });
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
  await expect(page.getByText(/(\d+) of \1 checks pass/)).toBeVisible({ timeout: 120_000 });
  const save = page.getByRole('button', { name: 'Save design system' });
  await expect(save).toBeEnabled({ timeout: 120_000 });
  await save.click();
  await expect(page.getByText(/Restart the MCP server/)).toBeVisible({ timeout: 180_000 });

  const file = readJson(`design-systems/${NAME}/design-system.json`);
  expect(file.source).toEqual({ kind: 'npm', package: PACKAGE, version: '1.0.0' });
  // The same description as the folder source's, apart from where the library comes from
  const committed = readJson('design-systems/acme/design-system.json');
  expect({ ...file, source: undefined }).toEqual({ ...committed, source: undefined });
  expect(readJson(`design-systems/${NAME}/package.json`).dependencies[PACKAGE]).toBe('1.0.0');
  // The registry's copy, not the workspace's fixture package of the same name
  expect(realpathSync(LINK)).toContain(path.join(ROOT, 'node_modules/.pnpm'));
  expect(registry.log).toContain('GET /@acme%2Fdesign-system 200');
  expect(catalogs()).toEqual([`${NAME}@1.0.0`]);
  expectNoToken();
  expect(workspaceFile()).toBe(workspaceBefore);
  expect(problems).toEqual([]);
});

/** A port nothing listens on. */
const freePort = () =>
  new Promise<number>((resolve) => {
    const server = net.createServer().listen(0, '127.0.0.1', () => {
      const { port } = server.address() as net.AddressInfo;
      server.close(() => resolve(port));
    });
  });

test('the hand-written acme app, built from the installed copy, passes the visual check', async ({
  baseURL,
}) => {
  test.setTimeout(300_000);
  const library = realpathSync(LINK);
  const screensDir = process.env.E2E_SCREENS_DIR ?? '';
  const outDir = await mkdtemp(path.join(tmpdir(), 'screen-builder-acme-npm-app-'));
  const demo = path.join(ROOT, 'apps/demo');
  const modules = new Set<string>();

  // The demo app, with its `@acme/design-system` imports taken from the package the registry gave
  await build({
    root: demo,
    configFile: path.join(demo, 'vite.config.ts'),
    logLevel: 'warn',
    resolve: {
      alias: [
        { find: /^@acme\/design-system\/styles\.css$/, replacement: `${library}/dist/styles.css` },
        { find: /^@acme\/design-system$/, replacement: `${library}/dist/index.js` },
      ],
      dedupe: ['react', 'react-dom'],
    },
    build: { outDir, emptyOutDir: true },
    plugins: [
      {
        name: 'record-modules',
        moduleParsed: ({ id }) => void modules.add(id),
      },
    ],
  });
  const acme = [...modules].filter((id) => /acme[-+]design-system/.test(id));
  expect(acme.length).toBeGreaterThan(3);
  for (const id of acme) expect(id).toContain(`${library}/`);

  const port = await freePort();
  const app = await preview({
    root: demo,
    configFile: path.join(demo, 'vite.config.ts'),
    logLevel: 'warn',
    build: { outDir },
    preview: { host: '127.0.0.1', port, strictPort: true },
  });
  const browser = await openBrowser();
  try {
    if (!browser.ok) throw new Error(browser.error);
    for (const screen of ['sign-up', 'account']) {
      // The saved acme screen, drawn with the design system installed from the registry
      const spec = readJson(`fixtures/screens/acme-${screen}.screen.json`);
      const name = `${NAME}-${screen}`;
      writeFileSync(
        path.join(screensDir, `${name}.screen.json`),
        `${JSON.stringify({ ...spec, designSystem: { name: NAME, version: '1.0.0' } }, null, 2)}\n`,
      );
      const loaded = await createFileStore({ dir: screensDir }).load(name);
      if (!loaded.ok) throw new Error(loaded.error.message);
      for (const width of WIDTHS) {
        const design = await captureDesign(browser.value, {
          preview: `${baseURL}/preview.html`,
          screen: { name, spec: loaded.value.spec, version: loaded.value.version },
          width,
        });
        if (!design.ok) throw new Error(design.error);
        const built = await captureUrl(
          browser.value,
          `http://127.0.0.1:${port}/acme-${screen}`,
          width,
        );
        if (!built.ok) throw new Error(built.error);
        const comparison = compareImages(design.value, built.value, { threshold: 0.01 });
        console.log(`  visual ${name} ${width}px: ${(comparison.share * 100).toFixed(2)}%`);
        const picture = test.info().outputPath(`${name}-${width}-side-by-side.png`);
        writeFileSync(picture, comparison.sideBySide);
        expect(comparison.pass, `${name} at ${width}px differs; see ${picture}`).toBe(true);
      }
    }
  } finally {
    if (browser.ok) await browser.value.close();
    await app.close();
    rmSync(outDir, { recursive: true, force: true });
  }
});

test('upgrades to 1.1.0 on the edit page: the diff first, the catalog only when accepted', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await expectDrawnByAcme(page, NAME, '1.0.0', '1.0.0');
  await page.goto(`/design-systems/${NAME}`);
  await page.getByRole('button', { name: 'Check for newer versions' }).click();
  const version = page.getByLabel('Version', { exact: true });
  await expect(version.locator(`option[value="${ACME_TOO_NEW}"]`)).toBeDisabled();
  await expect(version).toHaveValue('1.1.0');
  await page.getByRole('button', { name: 'Install and compare' }).click();

  await expect(page.getByRole('heading', { name: /Changed components/ })).toBeVisible({
    timeout: 180_000,
  });
  await expect(page.getByText('Badge', { exact: true })).toBeVisible();
  await expect(page.getByText(new RegExp(ACME_NEW_TONE)).first()).toBeVisible();
  // Nothing was written yet: the saved file still says 1.0.0
  expect(readJson(`design-systems/${NAME}/design-system.json`).source.version).toBe('1.0.0');

  await page.getByRole('button', { name: 'Write new catalog' }).click();
  // Saving runs pnpm install, after which Vite may reload the page, so wait for the files instead
  await expect
    .poll(() => existsSync(path.join(ROOT, 'catalogs', `${NAME}@1.1.0`, 'catalog.json')), {
      timeout: 180_000,
    })
    .toBe(true);
  expect(readJson(`design-systems/${NAME}/design-system.json`).source.version).toBe('1.1.0');
  expect(catalogs()).toEqual([`${NAME}@1.0.0`, `${NAME}@1.1.0`]);
  expectNoToken();
  await expectDrawnByAcme(page, NAME, '1.1.0', '1.1.0');
});

test('says how to sign in when the user is revoked, and changes nothing', async ({ page }) => {
  test.setTimeout(120_000);
  const files = [
    `design-systems/${NAME}/design-system.json`,
    `design-systems/${NAME}/package.json`,
    'pnpm-lock.yaml',
    'pnpm-workspace.yaml',
  ];
  const before = files.map(read);
  registry.revoke(user);
  await page.goto(`/design-systems/${NAME}`);
  await page.getByRole('button', { name: 'Check for newer versions' }).click();
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('The registry refused you');
  await expect(alert).toContainText(`npm login --registry ${registry.origin}\``);
  await expect(alert).toContainText('keep working');
  await expect(page.getByRole('button', { name: 'Install and compare' })).toHaveCount(0);
  expect(files.map(read)).toEqual(before);
  expectNoToken();
  // What was added still lists
  await page.goto('/design-systems');
  await expect(page.getByText(`${PACKAGE}@1.1.0`)).toBeVisible();
});
