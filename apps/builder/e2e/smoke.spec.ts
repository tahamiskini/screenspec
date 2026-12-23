import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, type FrameLocator, type Locator, type Page, test } from '@playwright/test';
import type { E2eId } from '../src/e2e-ids.ts';

const SCREEN = 'smoke';
const TITLE = 'Welcome back';
/** The text a new Button gets from its catalog sample. */
const BUTTON = 'Continue';

/** The folder the test server saves to; playwright.config.ts creates it. */
const screensDir = () => {
  const dir = process.env.E2E_SCREENS_DIR;
  if (!dir) throw new Error('E2E_SCREENS_DIR is not set; run the test with `pnpm e2e`.');
  return dir;
};

/** The canvas is in an iframe (ADR 28), so its queries go through the frame. */
const canvasFrame = (page: Page) => page.locator('iframe.canvas-frame');
const canvas = (page: Page) => page.frameLocator('iframe.canvas-frame');
const mainRegion = (page: Page) => canvas(page).getByRole('region', { name: 'Region main' });

/** Looks an element up by its `data-e2e` id (the config's `testIdAttribute`). Only ids from `E2eId` type-check, so a typo fails `tsc`. */
const getByE2e = (scope: Page | Locator | FrameLocator, id: E2eId) => scope.getByTestId(id);

const status = (page: Page) => getByE2e(page, 'toolbar:status');

/** The draggable box in the component list for one component. */
const listItem = (page: Page, component: string) => getByE2e(page, `case-row:${component}`);

/**
 * Drags with real mouse events. dnd-kit starts a drag after the pointer moves a few pixels and needs
 * several move events to track it, so the pointer moves in steps. `at` picks the point inside the
 * target: `center` or just above its `bottom` edge (clear of the content in a region).
 */
async function dragTo(
  page: Page,
  source: Locator,
  target: Locator,
  at: 'center' | 'bottom' = 'center',
) {
  const from = await centerOf(source);
  const box = await boxOf(target);
  const to = {
    x: box.x + box.width / 2,
    y: at === 'center' ? box.y + box.height / 2 : box.y + box.height - 8,
  };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 10, from.y + 10, { steps: 5 });
  await page.mouse.move(to.x, to.y, { steps: 20 });
  await page.mouse.up();
  // dnd-kit swallows clicks for 50ms after a drop, so the drop itself doesn't click.
  await page.waitForTimeout(100);
}

async function boxOf(locator: Locator) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  if (!box) throw new Error('The element has no box on the page.');
  return box;
}

async function centerOf(locator: Locator) {
  const box = await boxOf(locator);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test('builds, saves, reopens, views and exports a screen', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));

  await page.goto('/');

  // Add a Title by clicking, then edit its text.
  await mainRegion(page).click();
  await page.getByRole('button', { name: 'Add Title' }).click();
  await page.getByRole('textbox', { name: 'Text' }).fill(TITLE);
  await expect(canvas(page).getByRole('heading', { name: TITLE })).toBeVisible();

  // Drag a Button from the list into the main region.
  await dragTo(page, listItem(page, 'Button'), mainRegion(page), 'bottom');
  await expect(canvas(page).getByRole('button', { name: BUTTON })).toBeVisible();

  // Drag a Card into the main region, then the Button into the Card.
  await dragTo(page, listItem(page, 'Card'), mainRegion(page), 'bottom');
  const card = getByE2e(canvas(page), 'node:Card');
  await expect(card).toBeVisible();
  await canvas(page).getByRole('button', { name: BUTTON }).click();
  await dragTo(page, canvas(page).getByRole('button', { name: /^Move Button/ }), card);
  await expect(card.getByRole('button', { name: BUTTON })).toBeVisible();

  // Undo the move, then redo it. The drop announces itself once the move has run.
  await expect(page.getByRole('status')).toContainText('Moved Button into Card');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(card.getByRole('button', { name: BUTTON })).toBeHidden();
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(card.getByRole('button', { name: BUTTON })).toBeVisible();

  // At phone width the frame is 375px wide, and a drag from the list still lands in it.
  const widths = page.getByRole('radiogroup', { name: 'Canvas width' });
  await widths.getByRole('radio', { name: /^Phone/ }).click();
  await expect(canvasFrame(page)).toHaveCSS('width', '375px');
  await dragTo(page, listItem(page, 'Badge'), mainRegion(page), 'bottom');
  await expect(page.getByRole('status')).toContainText('Added Badge into');
  await expect(getByE2e(canvas(page), 'node:Badge')).toBeVisible();

  // Name the file and save.
  await page.getByRole('textbox', { name: 'Screen file name' }).fill(SCREEN);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(status(page)).toHaveText('Saved');

  const saved = readFileSync(path.join(screensDir(), `${SCREEN}.screen.json`), 'utf8');
  const spec = JSON.parse(saved);
  const nodes: { component: string; slots?: { children?: unknown[] } }[] = spec.regions.main;
  const savedCard = nodes.find((node) => node.component === 'Card');
  expect(nodes.find((node) => node.component === 'Title')?.slots?.children).toEqual([TITLE]);
  expect(savedCard?.slots?.children).toEqual([expect.objectContaining({ component: 'Button' })]);

  // Reload and open the saved screen.
  await page.reload();
  await page.getByRole('combobox', { name: 'Open a saved screen' }).click();
  await page.getByRole('option', { name: SCREEN }).click();
  await expect(canvas(page).getByRole('heading', { name: TITLE })).toBeVisible();
  await expect(
    getByE2e(canvas(page), 'node:Card').getByRole('button', { name: BUTTON }),
  ).toBeVisible();
  await expect(status(page)).not.toHaveText('Unsaved changes');
  // The width choice survives the reload.
  await expect(page.getByRole('radio', { name: /^Phone/ })).toBeChecked();
  await expect(canvasFrame(page)).toHaveCSS('width', '375px');

  // Export TSX while the screen is open.
  await page.getByRole('button', { name: 'Export' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: 'TSX (.tsx)' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.tsx$/);
  expect(readFileSync(await file.path(), 'utf8')).toContain('<Button');

  // The live view shows the content and none of the editing UI.
  await page.goto(`/view/${SCREEN}`);
  await expect(page.getByRole('heading', { name: TITLE })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Region main' })).toHaveCount(0);

  expect(problems).toEqual([]);
});

test('Tailwind styles the panels and never reaches the canvas frame', async ({ page }) => {
  await page.goto('/');
  await expect(canvasFrame(page)).toBeVisible();
  await expect(canvas(page).getByRole('region', { name: 'Region main' })).toBeVisible();

  const css = await page.evaluate(() => {
    const frame = document.querySelector<HTMLIFrameElement>('iframe.canvas-frame');
    const frameText = [...(frame?.contentDocument?.querySelectorAll('style') ?? [])]
      .map((style) => style.textContent)
      .join('');
    const parentRules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]);
    return {
      frameHasTailwind: frameText.includes('--tw-') || frameText.includes('tailwindcss'),
      frameHasPreflight: frameText.includes('::file-selector-button'),
      parentHasTailwind: parentRules.some((rule) => rule.cssText.includes('--tw-')),
    };
  });

  expect(css).toEqual({
    frameHasTailwind: false,
    frameHasPreflight: false,
    parentHasTailwind: true,
  });
});

test("a second design system's styles stay in the canvas frame and the panels keep their own", async ({
  page,
}) => {
  await page.goto('/');
  const parentTokens = () =>
    page.evaluate(() => {
      const root = getComputedStyle(document.documentElement);
      const sheets = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]);
      return {
        paper: root.getPropertyValue('--paper').trim(),
        ink: root.getPropertyValue('--ink').trim(),
        primary: root.getPropertyValue('--primary').trim(),
        hasThemeRules: sheets.some((rule) => rule.cssText.includes('shadcn-theme')),
      };
    });
  const before = await parentTokens();
  expect(before.hasThemeRules).toBe(false);

  await page.getByRole('combobox', { name: 'Open a saved screen' }).click();
  await page.getByRole('option', { name: /shadcn-login/ }).click();
  const signIn = canvas(page).getByRole('button', { name: 'Sign in' });
  await expect(signIn).toBeVisible();

  // The frame has shadcn's theme and Tailwind, and none of the builder's own tokens.
  const frame = await page.evaluate(() => {
    const frameDocument =
      document.querySelector<HTMLIFrameElement>('iframe.canvas-frame')?.contentDocument;
    const theme = frameDocument?.querySelector('.shadcn-theme');
    const button = frameDocument?.querySelector('button');
    return {
      primary: theme ? getComputedStyle(theme).getPropertyValue('--primary').trim() : null,
      ink: theme ? getComputedStyle(theme).getPropertyValue('--ink').trim() : null,
      buttonBackground: button ? getComputedStyle(button).backgroundColor : null,
    };
  });
  expect(frame.primary).toBe('oklch(0.205 0 0)');
  expect(frame.ink).toBe('');
  expect(frame.buttonBackground).not.toBe('rgba(0, 0, 0, 0)');

  // The panels did not change.
  expect(await parentTokens()).toEqual(before);
});

test('drags a Stack into a card part and a component into the Stack', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Open a saved screen' }).click();
  await page.getByRole('option', { name: /shadcn-login/ }).click();
  const signIn = canvas(page).getByRole('button', { name: 'Sign in' }).last();
  await expect(signIn).toBeVisible();

  // The footer holds the button; drop a Stack on it, then drag the button into the Stack.
  const footer = getByE2e(canvas(page), 'node:CardFooter');
  await dragTo(page, listItem(page, '@stack'), footer);
  const stack = getByE2e(footer, 'node:@stack');
  await expect(stack).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Added Stack into');

  await signIn.click();
  await dragTo(page, canvas(page).getByRole('button', { name: /^Move Button/ }), stack);
  await expect(page.getByRole('status')).toContainText('Moved Button into Stack');
  await expect(stack.getByRole('button', { name: 'Sign in' })).toBeVisible();

  // Undo puts the button back in the footer, beside the empty Stack.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(stack.getByRole('button', { name: 'Sign in' })).toBeHidden();
  await expect(footer.getByRole('button', { name: 'Sign in' })).toBeVisible();
});

test.describe('a drag from the component list on a long screen', () => {
  test.use({ viewport: { width: 1536, height: 768 } });

  /** Opens the screen and picks the Button up. Its checkbox is near the bottom of the window. */
  async function pickUpButton(page: Page) {
    await page.goto('/');
    await page.getByRole('combobox', { name: 'Open a saved screen' }).click();
    await page.getByRole('option', { name: /team-members/ }).click();
    const box = await boxOf(canvas(page).getByRole('checkbox', { name: 'Send a welcome email' }));
    const row = listItem(page, 'Button');
    const from = await centerOf(row);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 10, from.y + 10, { steps: 5 });
    return { row, underCheckbox: { x: box.x + box.width / 2, y: box.y + box.height + 4 } };
  }

  /** Scrolls the list around a row by `by` pixels and returns how far it is scrolled then. */
  const scrollList = (row: Locator, by = 0) =>
    row.evaluate((element, distance) => {
      let list = element.parentElement;
      while (list && getComputedStyle(list).overflowY !== 'auto') list = list.parentElement;
      if (!list) throw new Error('The row is not in a scrolling list.');
      list.scrollTop += distance;
      return list.scrollTop;
    }, by);

  test('lands under a pointer that rests near the bottom of the window', async ({ page }) => {
    const { row, underCheckbox } = await pickUpButton(page);
    const scrolled = await scrollList(row);
    await page.mouse.move(underCheckbox.x, underCheckbox.y, { steps: 20 });
    // Long enough for dnd-kit to scroll the list, if it were allowed to.
    await page.waitForTimeout(400);
    expect(await scrollList(row)).toBe(scrolled);
    await page.mouse.up();
    await expect(page.getByRole('status')).toContainText('Added Button into');
    await expect(canvas(page).getByRole('button', { name: BUTTON })).toBeVisible();
  });

  test('lands under the pointer when the list scrolled during the drag', async ({ page }) => {
    const { row, underCheckbox } = await pickUpButton(page);
    expect(await scrollList(row, 200)).toBeGreaterThanOrEqual(200);
    await page.mouse.move(underCheckbox.x, underCheckbox.y, { steps: 20 });
    await page.mouse.up();
    await expect(page.getByRole('status')).toContainText('Added Button into');
    await expect(canvas(page).getByRole('button', { name: BUTTON })).toBeVisible();
  });
});
