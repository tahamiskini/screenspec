import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { E2E_DESIGN_SYSTEM, removeE2eFiles } from './e2e-design-system.ts';

const SCREEN = 'e2e-kite-screen';

const screensDir = () => {
  const dir = process.env.E2E_SCREENS_DIR;
  if (!dir) throw new Error('E2E_SCREENS_DIR is not set; run the test with `pnpm e2e`.');
  return dir;
};

// Named so it sorts after smoke.spec.ts: the dev server's globs go stale when the design system is deleted again.
// The wizard saves into the repository itself (design-systems/ and catalogs/). global-teardown also
// removes it and restores pnpm-lock.yaml; deleting here keeps later specs from seeing a third design system.
test.afterAll(() => {
  removeE2eFiles([E2E_DESIGN_SYSTEM]);
});

test('adds a design system from a folder, then builds and saves a screen with it', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));

  await page.goto('/design-systems');
  await page.getByRole('link', { name: 'Add design system' }).click();

  // 1 Find
  await expect(page.getByRole('heading', { name: 'Find your library' })).toBeVisible();
  await page.getByLabel('Design system name').fill(E2E_DESIGN_SYSTEM);
  await page.getByLabel('Library folder').fill('fixtures/kite-ui');
  const next = page.getByRole('button', { name: 'Next', exact: true });
  await next.click();

  // 2 to 5: accept every suggestion
  await expect(page.getByRole('heading', { name: 'Theme and styles' })).toBeVisible();
  await next.click();
  await expect(page.getByRole('heading', { name: 'Pick components' })).toBeVisible();
  await next.click();
  await expect(page.getByRole('heading', { name: 'Props', exact: true })).toBeVisible();
  await next.click();
  await expect(page.getByRole('heading', { name: 'Spacing' })).toBeVisible();
  await next.click();

  // 6 Check and save: writes design-systems/e2e-kite/, runs pnpm install and extracts the catalog
  await expect(page.getByRole('heading', { name: 'Check and save' })).toBeVisible();
  const save = page.getByRole('button', { name: 'Save design system' });
  await expect(save).toBeEnabled({ timeout: 120_000 });
  await save.click();
  await expect(page.getByText(/Restart the MCP server/)).toBeVisible({ timeout: 180_000 });

  // A fresh page load makes Vite find the new folder and catalog
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Components' })).toBeVisible();
  // Vite may reload the page once after the install (it re-optimizes dependencies); open the menu again if so
  const menuItem = page.getByRole('menuitem', { name: new RegExp(E2E_DESIGN_SYSTEM) });
  await expect(async () => {
    if (!(await menuItem.isVisible()))
      await page.getByRole('button', { name: 'New screen' }).click();
    await expect(menuItem).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 60_000 });
  await menuItem.click();

  const canvas = page.frameLocator('iframe.canvas-frame');
  const main = canvas.getByRole('region', { name: 'Region main' });
  await main.click();
  await page.getByRole('button', { name: 'Add Button' }).click();
  await expect(canvas.getByTestId('node:Button')).toBeVisible();

  await page.getByRole('textbox', { name: 'Screen file name' }).fill(SCREEN);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByTestId('toolbar:status')).toHaveText('Saved');

  const saved = JSON.parse(readFileSync(path.join(screensDir(), `${SCREEN}.screen.json`), 'utf8'));
  expect(saved.designSystem.name).toBe(E2E_DESIGN_SYSTEM);
  expect(JSON.stringify(saved.regions)).toContain('"Button"');
  expect(problems).toEqual([]);
});

test.describe('a write from another origin is refused', () => {
  for (const url of ['/api/screens/x', `/api/design-systems/${'e2e-x'}`]) {
    test(`PUT ${url}`, async ({ request }) => {
      const response = await request.put(url, {
        headers: { Origin: 'http://evil.example', 'Content-Type': 'application/json' },
        data: {},
      });
      expect(response.status()).toBe(403);
    });
  }
});
