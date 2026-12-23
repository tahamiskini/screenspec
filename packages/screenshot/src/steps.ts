import { err, ok, type Result } from '@screen-builder/catalog';
import type { Page } from 'playwright';
import { engine, openPage, type ScreenBrowser } from './capture.ts';

/**
 * One step of a behaviour check, as data. Buttons are found by their name and fields by their label; both
 * match part of the text, without looking at case.
 */
export type PageStep =
  | { readonly fill: string; readonly with: string }
  | { readonly click: string }
  | { readonly expectText: string }
  | { readonly expectValue: string; readonly is: string }
  | { readonly expectEnabled: string }
  | { readonly expectDisabled: string };

const STEP_MS = 3_000;

async function until(check: () => Promise<boolean>): Promise<boolean> {
  const end = Date.now() + STEP_MS;
  while (Date.now() < end) {
    if (await check()) return true;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return check();
}

/** Does one step. Returns what went wrong, or `undefined`. */
async function doStep(page: Page, step: PageStep): Promise<string | undefined> {
  const button = (name: string) => page.getByRole('button', { name }).first();
  const field = (label: string) => page.getByLabel(label).first();
  if ('fill' in step) {
    await field(step.fill).fill(step.with, { timeout: STEP_MS });
    return undefined;
  }
  if ('click' in step) {
    await button(step.click).click({ timeout: STEP_MS });
    return undefined;
  }
  if ('expectText' in step) {
    const text = page.getByText(step.expectText).first();
    return (await until(() => text.isVisible())) ? undefined : `no text "${step.expectText}"`;
  }
  if ('expectValue' in step) {
    const read = () => field(step.expectValue).inputValue({ timeout: STEP_MS });
    return (await until(async () => (await read()) === step.is))
      ? undefined
      : `"${step.expectValue}" is "${await read()}", not "${step.is}"`;
  }
  const enabled = 'expectEnabled' in step;
  const name = 'expectEnabled' in step ? step.expectEnabled : step.expectDisabled;
  const right = await until(
    async () => (await button(name).isEnabled({ timeout: STEP_MS })) === enabled,
  );
  return right ? undefined : `"${name}" is ${enabled ? 'disabled' : 'enabled'}`;
}

/** Opens `url` on a fresh page and does the steps in order. The error value says which step failed and how. */
export async function runSteps(
  handle: ScreenBrowser,
  url: string,
  steps: readonly PageStep[],
): Promise<Result<undefined, string>> {
  const { page, close } = await openPage(engine(handle), 1280);
  try {
    await page.goto(url, { waitUntil: 'networkidle', timeout: 30_000 });
    for (const [index, step] of steps.entries()) {
      const problem = await doStep(page, step);
      if (problem) return err(`step ${index + 1}: ${problem}`);
    }
    return ok(undefined);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return err(message.split('\n')[0] ?? message);
  } finally {
    await close();
  }
}
