import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { E2E_MUI_DESIGN_SYSTEM } from './e2e-design-system.ts';

/**
 * M7 (ADR 34 decision 7): MUI added from npm only through the wizard. It needs the network, so it only runs
 * with `MUI_E2E=1`. By default the design system is `e2e-mui`, removed again by global-teardown.
 * `MUI_E2E=1 MUI_NAME=mui pnpm e2e mui` adds it as `mui` and keeps it (the way `design-systems/mui`, its
 * catalog and the two `mui-*` screens were made).
 */
const NAME = process.env.MUI_NAME ?? E2E_MUI_DESIGN_SYSTEM;
const ROOT = path.resolve(import.meta.dirname, '../../..');
const MUI_VERSION = '9.6.0';
// MUI's Stack is picked in the spacing step only: it is the built-in Stack then
const COMPONENTS = ['Alert', 'Button', 'Card', 'Chip', 'TextField', 'Typography'];

/**
 * What a person changes in the `frame.tsx` the wizard started (ADR 34 decision 2: it is code by design):
 * MUI's `CssBaseline` next to the theme. The wizard's template already puts the styles into the canvas frame.
 */
function addCssBaseline(frame: string): string {
  const provider = '<ThemeProvider theme={theme}>{children}</ThemeProvider>';
  expect(frame).toContain('createTheme()');
  expect(frame).toContain('<CacheProvider value={cache}>');
  expect(frame).toContain(provider);
  return frame
    .replace(
      /import \{ createTheme, ThemeProvider \}/,
      'import { CssBaseline, createTheme, ThemeProvider }',
    )
    .replace(
      provider,
      `<ThemeProvider theme={theme}>
        <CssBaseline />
        {children}
      </ThemeProvider>`,
    );
}

test.skip(process.env.MUI_E2E !== '1', 'needs the network: run with MUI_E2E=1');

test.describe.configure({ mode: 'serial' });

test('adds @mui/material from npm through all six steps', async ({ page }) => {
  test.setTimeout(900_000);
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  // Actions fail with a page snapshot instead of waiting out the whole test
  page.setDefaultTimeout(60_000);

  await page.goto('/design-systems/new');

  // 1 Find: the npm source, the version past the release age, and the peers MUI's styling needs
  await expect(page.getByRole('heading', { name: 'Find your library' })).toBeVisible();
  await page.getByRole('radio', { name: /npm package/ }).check();
  await page.getByLabel('Design system name').fill(NAME);
  await page.getByLabel('Package name').fill('@mui/material');
  await page.getByRole('button', { name: 'List versions' }).click();
  await page.getByLabel('Version to install').selectOption(MUI_VERSION);
  await page.getByRole('button', { name: 'Install and read' }).click();
  await expect(page.getByText('Install more packages with it')).toBeVisible({ timeout: 300_000 });
  // MUI's styling needs Emotion, an optional peer that the design system has to depend on itself (pnpm leaves
  // it out, or takes it from another package of the repository), and its frame needs `@emotion/cache`
  for (const extra of ['@emotion/react', '@emotion/styled', '@emotion/cache']) {
    await page.getByRole('checkbox', { name: new RegExp(`^${extra}`) }).check();
  }
  await page.getByRole('button', { name: 'Install these too and read again' }).click();
  // Gone from the list once the design system depends on it
  await expect(page.getByRole('checkbox', { name: /^@emotion\/react/ })).toHaveCount(0, {
    timeout: 300_000,
  });
  const next = page.getByRole('button', { name: 'Next', exact: true });
  await next.click();

  // 2 Theme: MUI's ThemeProvider needs a theme object, so the wizard starts a frame.tsx
  await expect(page.getByRole('heading', { name: 'Theme and styles' })).toBeVisible();
  await page.getByRole('button', { name: 'Start a frame.tsx instead' }).click();
  await page.getByRole('button', { name: 'Write frame.tsx' }).click();
  await expect(page.getByText(/Written to/)).toBeVisible();
  const frameFile = path.join(ROOT, 'design-systems', NAME, 'frame.tsx');
  writeFileSync(frameFile, addCssBaseline(readFileSync(frameFile, 'utf8')));
  await page.getByRole('button', { name: 'Reload frame.tsx' }).click();
  await expect(page.getByText('One sample component rendered without errors.')).toBeVisible({
    timeout: 120_000,
  });
  await next.click();

  // 3 Pick: the six components, and Stack for the spacing step. Card's parts come in the next step.
  await expect(page.getByRole('heading', { name: 'Pick components' })).toBeVisible();
  await page.getByRole('button', { name: 'Select none' }).click();
  for (const component of COMPONENTS) {
    await page.getByLabel('Search exports').fill(component);
    await page.getByRole('checkbox', { name: new RegExp(`^${component} from`) }).check();
  }
  await page.getByLabel('Search exports').fill('');
  await expect(page.getByText(`${COMPONENTS.length} of `)).toBeVisible();
  await next.click();

  // 4 Props: confirm Card's three parts; close Typography's open list of colours
  await expect(page.getByRole('heading', { name: 'Props', exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Card\b/ }).click();
  for (const part of ['CardActions', 'CardContent', 'CardHeader']) {
    await page.getByRole('button', { name: `Confirm ${part} as a part of Card` }).click();
  }
  await expect(page.getByText('Confirmed')).toHaveCount(3);
  // MUI pads a CardContent that is the card's `:last-child`, which inside the canvas's wrapper it always is
  await page.getByRole('checkbox', { name: 'Draw CardContent without a wrapper' }).check();
  await page.getByRole('button', { name: /^Typography\b/ }).click();
  await page.getByLabel('Close the list of color to these values').check();
  await page.getByRole('button', { name: /^TextField\b/ }).click();
  await page.getByLabel('Close the list of type to these values').check();
  // A field's children are its menu options, which no chosen component is: without the switch the field would
  // take any component inside it, and click-to-add would nest the next field there
  await page.getByRole('switch', { name: 'Designers can set children' }).click();
  await next.click();

  // 5 Spacing: Stack, whose spacing prop counts theme units of 8px
  await expect(page.getByRole('heading', { name: 'Spacing' })).toBeVisible();
  await expect(page.getByText('<Stack spacing=')).toBeVisible();
  await page.getByLabel('Pixels in one unit of the gap prop').fill('8');
  await expect(page.getByText('spacing={1.5}').first()).toBeVisible();
  await next.click();

  // 6 Check and save
  await expect(page.getByRole('heading', { name: 'Check and save' })).toBeVisible();
  await expect(page.getByText(/\d+ of \d+ checks pass/)).toBeVisible({ timeout: 180_000 });
  const save = page.getByRole('button', { name: 'Save design system' });
  await expect(save).toBeEnabled({ timeout: 120_000 });
  // Every chosen component drew: the footer names the ones that didn't
  await expect(page.getByText(/^Save anyway/)).toHaveCount(0);
  await expect(page.getByText(/(\d+) of \1 checks pass/)).toBeVisible();
  await save.click();
  await expect(page.getByText(/Restart the MCP server/)).toBeVisible({ timeout: 300_000 });

  const folder = path.join(ROOT, 'design-systems', NAME);
  const file = JSON.parse(readFileSync(path.join(folder, 'design-system.json'), 'utf8'));
  expect(file.source).toEqual({ kind: 'npm', package: '@mui/material', version: MUI_VERSION });
  expect(existsSync(frameFile)).toBe(true);
  expect(problems).toEqual([]);
});

const screensDir = () => {
  const dir = process.env.E2E_SCREENS_DIR;
  if (!dir) throw new Error('E2E_SCREENS_DIR is not set; run the test with `pnpm e2e`.');
  return dir;
};

/** The editor's click-to-add and right panel, as acme.spec.ts uses them. */
function editor(page: Page) {
  const canvas = page.frameLocator('iframe.canvas-frame');
  const main = canvas.getByRole('region', { name: 'Region main' });
  const add = (component: string) =>
    page.getByRole('button', { name: `Add ${component}`, exact: true }).click();
  return {
    canvas,
    add,
    /** Adds to the end of the main region. */
    async addToMain(component: string) {
      await main.click({ position: { x: 4, y: 4 } });
      await add(component);
    },
    /** Selects a row by clicking its empty right end, so the next add goes into it. */
    async selectRow(nth: number) {
      const row = canvas.getByTestId('node:@stack').nth(nth);
      const box = await row.boundingBox();
      if (!box) throw new Error('The row has no box');
      await row.click({ position: { x: box.width - 6, y: 4 } });
    },
    async text(value: string, slot?: string) {
      await page
        .getByRole('button', { name: slot ? `Add text to ${slot}` : 'Add text', exact: true })
        .click();
      await page
        .getByRole('textbox', { name: `Text 1 in ${slot ?? 'children'}`, exact: true })
        .fill(value);
    },
    async choose(value: string) {
      await page.getByRole('radio', { name: value, exact: true }).click();
    },
    async pick(name: string, value: string) {
      await page.getByRole('combobox', { name, exact: true }).click();
      await page.getByRole('option', { name: value, exact: true }).click();
    },
    async save(name: string) {
      await page.getByRole('textbox', { name: 'Screen file name' }).fill(name);
      await page.getByRole('button', { name: 'Save' }).click();
      await expect(page.getByTestId('toolbar:status')).toHaveText('Saved');
    },
  };
}

async function newScreen(page: Page, title: string) {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Components' })).toBeVisible();
  const menuItem = page.getByRole('menuitem', { name: new RegExp(`^${NAME} `) });
  await expect(async () => {
    if (!(await menuItem.isVisible()))
      await page.getByRole('button', { name: 'New screen' }).click();
    await expect(menuItem).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 60_000 });
  await menuItem.click();
  await expect(page.getByText(new RegExp(`^${NAME}$`))).toBeVisible();
  await expect(
    page.frameLocator('iframe.canvas-frame').getByRole('region', { name: 'Region main' }),
  ).toBeVisible();
  await page.getByRole('textbox', { name: 'Title', exact: true }).fill(title);
}

const LOGIN = `${NAME}-login`;
const SETTINGS = `${NAME}-settings`;

test('builds and saves the two MUI screens in the editor', async ({ page }) => {
  test.setTimeout(300_000);
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  page.setDefaultTimeout(20_000);
  const ed = editor(page);
  const shot = (name: string) =>
    page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });

  await newScreen(page, 'MUI login');
  await ed.addToMain('Card');
  await ed.add('CardHeader');
  await ed.text('Welcome back', 'title');
  await ed.text('Sign in to your account', 'subheader');
  await ed.add('CardContent');
  await ed.add('CardActions');
  // A part's own padding selects the part
  await ed.canvas.getByTestId('node:CardContent').click({ position: { x: 2, y: 2 } });
  await ed.add('Stack');
  await ed.add('TextField');
  await ed.text('Email', 'label');
  await ed.pick('type', 'email');
  await ed.add('TextField');
  await ed.text('Password', 'label');
  await ed.pick('type', 'password');
  await ed.canvas.getByTestId('node:CardActions').click({ position: { x: 2, y: 2 } });
  await ed.add('Button');
  await ed.choose('contained');
  await ed.text('Sign in');
  await ed.canvas.getByTestId('node:CardActions').click({ position: { x: 2, y: 2 } });
  await ed.add('Button');
  await ed.text('Forgot password?');
  await shot(LOGIN);
  await ed.save(LOGIN);

  await newScreen(page, 'MUI settings');
  await ed.addToMain('Typography');
  await ed.pick('variant', 'h4');
  await ed.text('Notification settings');
  await ed.addToMain('Typography');
  await ed.pick('color', 'textSecondary');
  await ed.text('Choose how we reach you.');
  await ed.addToMain('Stack');
  await ed.choose('row');
  await ed.add('Chip');
  await ed.pick('color', 'primary');
  await ed.text('Team plan', 'label');
  await ed.add('Chip');
  await ed.pick('color', 'success');
  await ed.choose('outlined');
  await ed.text('Email on', 'label');
  await ed.addToMain('Alert');
  // Alert has both `color` and `severity` with these values
  await page
    .getByRole('radiogroup', { name: 'severity' })
    .getByRole('radio', { name: 'warning' })
    .click();
  await ed.text('Your email address is not verified.');
  await ed.addToMain('Stack');
  await ed.choose('row');
  const buttons: [string | undefined, string][] = [
    ['contained', 'Save changes'],
    ['outlined', 'Send test email'],
    [undefined, 'Cancel'],
  ];
  for (const [variant, label] of buttons) {
    await ed.selectRow(1);
    await ed.add('Button');
    if (variant) await ed.choose(variant);
    await ed.text(label);
  }
  await shot(SETTINGS);
  await ed.save(SETTINGS);

  for (const name of [LOGIN, SETTINGS]) {
    const file = path.join(screensDir(), `${name}.screen.json`);
    expect(JSON.parse(readFileSync(file, 'utf8')).designSystem.name).toBe(NAME);
    if (NAME === 'mui') copyFileSync(file, path.join(ROOT, 'screens', `${name}.screen.json`));
  }
  expect(problems).toEqual([]);
});
