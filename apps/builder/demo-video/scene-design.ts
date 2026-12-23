/** Scene 3: finish a partly built screen, fix a value the design system doesn't have, save. */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { BUILDER_URL, SCREENS, WORK } from './config.ts';
import { record } from './recorder.ts';

interface Node {
  component: string;
  id: string;
  props?: Record<string, unknown>;
  slots?: Record<string, (Node | string)[]>;
}

/** The saved screen without its button, and with a badge variant that Mantine doesn't have. */
function partlyBuilt(): string {
  const spec = JSON.parse(readFileSync(path.join(WORK, 'tm.json'), 'utf8'));
  const visit = (node: Node) => {
    if (node.id === 'n22') node.props = { ...node.props, variant: 'soft' };
    if (!node.slots?.children) return;
    node.slots.children = node.slots.children.filter(
      (child) => typeof child === 'string' || child.component !== 'Button',
    );
    for (const child of node.slots.children) if (typeof child !== 'string') visit(child);
  };
  for (const nodes of Object.values(spec.regions) as Node[][]) nodes.forEach(visit);
  return `${JSON.stringify(spec, null, 2)}\n`;
}

writeFileSync(path.join(SCREENS, 'team-members.screen.json'), partlyBuilt());

const r = await record('3-design', { scale: 1.25, start: { x: 760, y: 560 } });
const { page } = r;
const canvas = page.frameLocator('iframe.canvas-frame');
await page.goto(BUILDER_URL);
await page.getByRole('combobox', { name: 'Open a saved screen' }).click();
await page.getByRole('option', { name: /team-members/ }).click();
await canvas.getByText('Alan Turing').waitFor();
await page.waitForTimeout(800);
await r.hold(0.6);

// Drag a real Button under the checkbox. The list is searched first, so it is short and doesn't scroll by
// itself during the drag.
await r.click(page.getByPlaceholder('Search components'), 0.5);
await r.type('but', 0.1);
await r.moveTo(page.locator('[data-e2e="case-row:Button"]'), 0.4);
const checkbox = await canvas.getByText('Send a welcome email').boundingBox();
if (!checkbox) throw new Error('No checkbox on the canvas');
await r.dragTo({ x: checkbox.x + 30, y: checkbox.y + checkbox.height - 8 }, 1.2);
await canvas.locator('[data-e2e="node:Button"]').waitFor();
await r.hold(0.7);

// Its text, then a prop
const text = page.getByRole('textbox', { name: 'Text', exact: true });
await r.click(text, 0.8);
await page.keyboard.press('Control+A');
await r.type('Send invite', 0.08);
await r.hold(0.4);
const fullWidth = page.getByRole('switch', { name: 'fullWidth' });
await fullWidth.scrollIntoViewIfNeeded();
await r.click(fullWidth, 0.7);
await r.hold(0.9);

// The value that doesn't exist: open it from the issues list and pick a valid one
await r.click(page.getByRole('button', { name: /Badge\.variant must be one of/ }), 0.8);
await r.hold(2.2);
await r.click(page.getByRole('combobox', { name: 'variant' }), 0.7);
await r.hold(0.4);
await r.click(page.getByRole('option', { name: 'light', exact: true }), 0.6);
await r.hold(1);
await page.getByText('This screen matches the catalog.').waitFor();

await r.click(page.getByRole('button', { name: 'Save', exact: true }), 0.8);
await page.getByText('Saved', { exact: true }).waitFor();
await r.moveTo({ x: 1180, y: 330 }, 0.6);
await r.hold(1);
await r.finish();
