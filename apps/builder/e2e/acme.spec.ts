import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { E2E_ACME_DESIGN_SYSTEM } from './e2e-design-system.ts';

/**
 * M9 (ADR 36): the realistic fixture library, `fixtures/acme-design-system`, added through the wizard
 * with every suggestion accepted and the three Card parts confirmed, no hand edits. By default it is added
 * as `e2e-acme`, removed again by global-teardown. `ACME_NAME=acme pnpm e2e acme` adds it as `acme` and keeps it
 * (the way `design-systems/acme` and its catalog were made).
 */
const NAME = process.env.ACME_NAME ?? E2E_ACME_DESIGN_SYSTEM;
const ROOT = path.resolve(import.meta.dirname, '../../..');

test('adds the acme library from its folder through all six steps, without hand edits', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));

  await page.goto('/design-systems/new');

  // 1 Find
  await expect(page.getByRole('heading', { name: 'Find your library' })).toBeVisible();
  await page.getByLabel('Design system name').fill(NAME);
  await page.getByLabel('Library folder').fill('fixtures/acme-design-system');
  const next = page.getByRole('button', { name: 'Next', exact: true });
  await next.click();

  // 2 Theme: the provider and stylesheet are suggested
  await expect(page.getByRole('heading', { name: 'Theme and styles' })).toBeVisible();
  await expect(page.getByText('@acme/design-system/styles.css')).toBeVisible();
  await expect(page.getByText('A theme object: a frame.tsx passes it to a provider')).toBeVisible();
  await expect(page.getByText('One sample component rendered without errors.')).toBeVisible();
  await next.click();

  // 3 Pick: Card's parts are chosen in the next step, so the selection stays as suggested
  await expect(page.getByRole('heading', { name: 'Pick components' })).toBeVisible();
  await next.click();

  // 4 Props: confirm the three Card parts
  await expect(page.getByRole('heading', { name: 'Props', exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Card\b/ }).click();
  for (const part of ['Header', 'Body', 'Footer']) {
    await page.getByRole('button', { name: `Confirm Card.${part} as a part of Card` }).click();
  }
  await expect(page.getByText('Confirmed')).toHaveCount(3);
  await next.click();

  // 5 Spacing: no component has a gap prop, so plain flex
  await expect(page.getByRole('heading', { name: 'Spacing' })).toBeVisible();
  await next.click();

  // 6 Check and save
  await expect(page.getByRole('heading', { name: 'Check and save' })).toBeVisible();
  await expect(page.getByText(/\d+ of \d+ checks pass/)).toBeVisible({ timeout: 120_000 });
  const save = page.getByRole('button', { name: 'Save design system' });
  await expect(save).toBeEnabled({ timeout: 120_000 });
  await save.click();
  await expect(page.getByText(/Restart the MCP server/)).toBeVisible({ timeout: 180_000 });

  const folder = path.join(ROOT, 'design-systems', NAME);
  const file = JSON.parse(readFileSync(path.join(folder, 'design-system.json'), 'utf8'));
  expect(file.source).toEqual({ kind: 'folder', path: '../../fixtures/acme-design-system' });
  const card = file.components.find((entry: { name: string }) => entry.name === 'Card');
  expect(card.parts).toEqual(['CardBody', 'CardFooter', 'CardHeader']);
  expect(file.theme.css).toEqual(['@acme/design-system/styles.css']);
  expect(existsSync(path.join(folder, 'frame.tsx'))).toBe(false);
  // Suggested from the names: where the list puts each component, and that a button flows inline
  const byName = (name: string) =>
    file.components.find((entry: { name: string }) => entry.name === name);
  expect(byName('Button')).toMatchObject({ category: 'Inputs', inline: true });
  expect(byName('Alert')).toMatchObject({ category: 'Feedback' });
  // The committed `design-systems/acme` came from this same run: no hand edits
  const committed = path.join(ROOT, 'design-systems/acme/design-system.json');
  if (NAME !== 'acme' && existsSync(committed)) {
    expect(file).toEqual(JSON.parse(readFileSync(committed, 'utf8')));
  }
  expect(problems).toEqual([]);
});

const SIGN_UP = `${NAME}-sign-up`;
const ACCOUNT = `${NAME}-account`;
const screensDir = () => {
  const dir = process.env.E2E_SCREENS_DIR;
  if (!dir) throw new Error('E2E_SCREENS_DIR is not set; run the test with `pnpm e2e`.');
  return dir;
};

/**
 * Adds components with the editor's click-to-add, and sets props in the right panel. A new component is
 * added inside the selected one when it takes children (a card, a stack, even a button), and after it
 * when it is a leaf, so a second button in a row needs the row selected again: `selectEnd` clicks the
 * empty end of a container, which selects it.
 */
function editor(page: Page) {
  const canvas = page.frameLocator('iframe.canvas-frame');
  const add = (component: string) =>
    page.getByRole('button', { name: `Add ${component}`, exact: true }).click();
  const main = canvas.getByRole('region', { name: 'Region main' });
  return {
    canvas,
    add,
    /** Selects the region the card, alert or stack goes into (its top left corner is empty space). */
    async selectMain() {
      await main.click({ position: { x: 4, y: 4 } });
    },
    /** Selects a container by clicking its empty right end (a row of small things) or top left (a footer's padding). */
    async selectEnd(
      id: Parameters<typeof canvas.getByTestId>[0],
      nth = 0,
      at: 'right' | 'corner' = 'corner',
    ) {
      const target = canvas.getByTestId(id).nth(nth);
      const box = await target.boundingBox();
      if (!box) throw new Error(`${id} has no box`);
      await target.click({
        position: at === 'right' ? { x: box.width - 6, y: 4 } : { x: 5, y: 5 },
      });
    },
    /** The part that was just added is selected; its text goes in the `Text` field. */
    async text(value: string, slot?: string) {
      await page
        .getByRole('button', { name: slot ? `Add text to ${slot}` : 'Add text', exact: true })
        .click();
      await page
        .getByRole('textbox', { name: `Text 1 in ${slot ?? 'children'}`, exact: true })
        .fill(value);
    },
    async title(value: string) {
      await page.getByRole('textbox', { name: 'Title', exact: true }).fill(value);
    },
    async prop(name: string, value: string) {
      await page.getByRole('textbox', { name, exact: true }).fill(value);
    },
    async choose(value: string) {
      await page.getByRole('radio', { name: value, exact: true }).click();
    },
    /** A prop with more than four values is a menu, not a row of buttons. */
    async pick(name: string, value: string) {
      await page.getByRole('combobox', { name, exact: true }).click();
      await page.getByRole('option', { name: value, exact: true }).click();
    },
    /** A new card with its three parts, left with the footer selected. */
    async cardWithParts() {
      await main.click({ position: { x: 4, y: 4 } });
      await add('Card');
      const card = canvas.getByTestId('node:Card').last();
      for (const part of ['CardHeader', 'CardBody', 'CardFooter']) {
        // The card's own 1px border is the one place that selects the card itself
        await card.click({ position: { x: 0, y: 20 } });
        await add(part);
      }
    },
    async save(name: string) {
      await page.getByRole('textbox', { name: 'Screen file name' }).fill(name);
      await page.getByRole('button', { name: 'Save' }).click();
      await expect(page.getByTestId('toolbar:status')).toHaveText('Saved');
    },
  };
}

async function newAcmeScreen(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Components' })).toBeVisible();
  const menuItem = page.getByRole('menuitem', { name: new RegExp(`^${NAME} `) });
  await expect(async () => {
    if (!(await menuItem.isVisible()))
      await page.getByRole('button', { name: 'New screen' }).click();
    await expect(menuItem).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 60_000 });
  await menuItem.click();
  // The new screen replaces the editor's state once its design system has loaded
  await expect(page.getByText(new RegExp(`^${NAME}$`))).toBeVisible();
  await expect(
    page.frameLocator('iframe.canvas-frame').getByRole('region', { name: 'Region main' }),
  ).toBeVisible();
}

test('builds and saves the two acme screens in the editor', async ({ page }) => {
  test.setTimeout(240_000);
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  page.setDefaultTimeout(10_000);
  const ed = editor(page);

  // Sign up: a card with a header, two fields and an alert in the body, and two buttons in the footer
  await newAcmeScreen(page);
  await ed.title('Acme sign up');
  await ed.cardWithParts();
  await ed.canvas.getByTestId('node:CardHeader').click();
  await ed.text('Create your account');
  await ed.canvas.getByTestId('node:CardBody').click();
  await ed.add('Stack');
  await ed.add('TextField');
  await ed.text('Full name', 'label');
  await ed.prop('placeholder', 'Ada Lovelace');
  await ed.add('TextField');
  await ed.text('Work email', 'label');
  await ed.text('We only use it to confirm your account.', 'description');
  await ed.prop('placeholder', 'ada@analytical.engine');
  await ed.add('Alert');
  await ed.choose('info');
  await ed.prop('title', 'Free for 14 days');
  await ed.text('No credit card needed.');
  await ed.selectEnd('node:CardFooter');
  await ed.add('Button');
  await ed.choose('ghost');
  await ed.text('Cancel');
  await ed.selectEnd('node:CardFooter');
  await ed.add('Button');
  await ed.text('Create account');
  await ed.save(SIGN_UP);

  // Account: an alert, then a card with a row of badges and a footer of buttons
  await newAcmeScreen(page);
  await ed.title('Acme account');
  await ed.selectMain();
  await ed.add('Alert');
  await ed.choose('warning');
  await ed.prop('title', 'Your card expires soon');
  await ed.text('Update your payment method before 1 March to keep the Team plan.');
  await ed.cardWithParts();
  await ed.canvas.getByTestId('node:CardHeader').click();
  await ed.text('Billing and plan');
  await ed.canvas.getByTestId('node:CardBody').click();
  await ed.add('Stack');
  await ed.choose('row');
  const badges: [string, string][] = [
    ['info', 'Team plan'],
    ['success', 'Paid'],
    ['warning', 'Card expiring'],
  ];
  for (const [tone, label] of badges) {
    await ed.add('Badge');
    await ed.pick('tone', tone);
    await ed.text(label);
    await ed.selectEnd('node:@stack', 0, 'right');
  }
  const buttons: [string, string][] = [
    ['primary', 'Update card'],
    ['secondary', 'Download invoices'],
    ['danger', 'Cancel plan'],
  ];
  for (const [variant, label] of buttons) {
    await ed.selectEnd('node:CardFooter');
    await ed.add('Button');
    await ed.choose(variant);
    await ed.text(label);
  }
  await ed.save(ACCOUNT);

  for (const name of [SIGN_UP, ACCOUNT]) {
    const saved = JSON.parse(readFileSync(path.join(screensDir(), `${name}.screen.json`), 'utf8'));
    expect(saved.designSystem.name).toBe(NAME);
    if (NAME === 'acme')
      copyFileSync(
        path.join(screensDir(), `${name}.screen.json`),
        path.join(ROOT, 'fixtures/screens', `${name}.screen.json`),
      );
  }
  expect(problems).toEqual([]);
});
