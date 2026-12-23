/** Scene 6: add the acme library through the wizard, then open a screen made with it. */
import { cpSync, existsSync } from 'node:fs';
import path from 'node:path';
import { WIZARD_SCREENS, WIZARD_URL, WORK } from './config.ts';
import { record } from './recorder.ts';

const ROOT = path.join(WORK, 'wizard/screenspec');
if (existsSync(path.join(ROOT, 'design-systems/acme')))
  throw new Error('acme is already in the wizard copy; run record.sh again.');

const r = await record('6-library', { scale: 1.25, start: { x: 700, y: 520 } });
const { page } = r;
await page.goto(`${WIZARD_URL}/design-systems/new`);
await page.getByRole('heading', { name: 'Find your library' }).waitFor();
await page.waitForTimeout(500);
const next = page.getByRole('button', { name: 'Next', exact: true });

await r.click(page.getByLabel('Design system name'), 0.4);
await r.type('acme', 0.05);
await r.click(page.getByLabel('Library folder'), 0.3);
await r.type('fixtures/acme-design-system', 0.02);
await r.click(next, 0.5);

await page.getByText('One sample component rendered without errors.').waitFor();
await r.hold(0.7);
await r.click(next, 0.2);

await page.getByRole('heading', { name: 'Pick components' }).waitFor();
await page.waitForTimeout(500);
await r.hold(1.3);
await r.click(next, 0.2);

await page.getByRole('heading', { name: 'Props', exact: true }).waitFor();
await r.click(page.getByRole('button', { name: /^Card\b/ }), 0.4);
for (const part of ['Body', 'Footer', 'Header'])
  await r.click(page.getByRole('button', { name: `Confirm Card.${part} as a part of Card` }), 0.25);
await r.hold(0.3);
await r.click(next, 0.4);

// Spacing: the suggestion stays; not recorded
await page.getByRole('heading', { name: 'Spacing' }).waitFor();
await next.click();
await page.getByText(/\d+ of \d+ checks pass/).waitFor({ timeout: 60_000 });
await r.hold(0.8);
const save = page.getByRole('button', { name: 'Save design system' });
await r.click(save, 0.3);
await page.getByText(/Restart the MCP server/).waitFor({ timeout: 120_000 });

cpSync(
  path.join(ROOT, 'fixtures/screens/acme-sign-up.screen.json'),
  path.join(WIZARD_SCREENS, 'acme-sign-up.screen.json'),
);
await page.waitForTimeout(1500);
await page.goto(WIZARD_URL);
await page.getByRole('combobox', { name: 'Open a saved screen' }).click();
await page.getByRole('option', { name: /acme-sign-up/ }).click();
const canvas = page.frameLocator('iframe.canvas-frame');
await canvas.getByRole('button', { name: 'Create account' }).waitFor();
await page.waitForTimeout(800);
await r.hold(0.8);
await r.click(canvas.getByRole('button', { name: 'Create account' }), 0.6);
await r.hold(1.8);
await r.finish();
