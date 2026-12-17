import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { type ParseArgsOptionsConfig, parseArgs } from 'node:util';
import { err, ok, type Result } from '@screen-builder/catalog';
import { createFileStore } from '@screen-builder/screens-store';
import {
  type Comparison,
  captureDesign,
  captureUrl,
  compareImages,
  openBrowser,
  type ScreenBrowser,
  WIDTHS,
  type Width,
} from '@screen-builder/screenshot';
import type { Spec } from '@screen-builder/spec';
import { z } from 'zod';
import { REPO_ROOT } from './sources.ts';

/** The preview file `pnpm build:preview` writes: the design picture is taken from it (ADR 35). */
export const DEFAULT_PREVIEW = path.join(REPO_ROOT, 'apps/builder/dist-preview/preview.html');

/** The width a picture is taken at when `--width` is not given. */
const DEFAULT_WIDTH = 1280;

const offeredWidth = z
  .number()
  .refine((value): value is Width => (WIDTHS as readonly number[]).includes(value), {
    message: `a width is one of ${WIDTHS.join(', ')}`,
  });
const width = z.coerce.number().pipe(offeredWidth);

const common = {
  screens: z.string(),
  preview: z.string(),
};

const screenshotSchema = z.object({
  name: z.string().min(1, 'give the name of a saved screen'),
  width: width.default(DEFAULT_WIDTH),
  out: z.string().optional(),
  ...common,
});

const compareSchema = z.object({
  name: z.string().min(1, 'give the name of a saved screen'),
  url: z
    .string({ error: 'give the URL of the running app' })
    .regex(/^https?:\/\/\S+$/, 'must be a full http(s) URL, like http://localhost:5173/login'),
  widths: z
    .string()
    .default(String(DEFAULT_WIDTH))
    .transform((text) => text.split(',').map((part) => Number(part.trim())))
    .pipe(z.array(offeredWidth).min(1)),
  threshold: z.coerce.number().min(0).max(1).default(0.01),
  out: z.string(),
  ...common,
});

/** What `screen-builder screenshot` was asked for. */
export type ScreenshotArgs = z.output<typeof screenshotSchema>;

/** What `screen-builder compare` was asked for. */
export type CompareArgs = z.output<typeof compareSchema>;

const OPTIONS = {
  width: { type: 'string' },
  out: { type: 'string' },
  preview: { type: 'string', default: DEFAULT_PREVIEW },
  screens: { type: 'string', default: 'screens' },
} satisfies ParseArgsOptionsConfig;

/** The first problem Zod found, with the option it is about. */
function firstIssue(error: z.ZodError): string {
  const issue = error.issues[0];
  if (!issue) return 'invalid arguments';
  const where =
    issue.path.length > 0
      ? `--${String(issue.path[0] === 'widths' ? 'width' : issue.path[0])}: `
      : '';
  return `${where}${issue.message}`;
}

/** Reads flags into strings and positionals, or says what is wrong with them. */
function readFlags(
  args: string[],
  extra: ParseArgsOptionsConfig,
): Result<{ values: Record<string, string | undefined>; name: string }, string> {
  try {
    const { values, positionals } = parseArgs({
      args,
      options: { ...OPTIONS, ...extra },
      allowPositionals: true,
    });
    if (positionals.length > 1) return err('give one screen name');
    return ok({ values: values as Record<string, string | undefined>, name: positionals[0] ?? '' });
  } catch (error) {
    return err((error as Error).message);
  }
}

/** Reads the flags of `screenshot`: `<name> [--width] [--out] [--preview] [--screens]`. */
export function parseScreenshotArgs(args: string[]): Result<ScreenshotArgs, string> {
  const flags = readFlags(args, {});
  if (!flags.ok) return flags;
  const { values, name } = flags.value;
  const result = screenshotSchema.safeParse({ name, ...values });
  return result.success ? ok(result.data) : err(firstIssue(result.error));
}

/** Reads the flags of `compare`: `<name> --url [--width] [--threshold] [--out] [--preview] [--screens]`. */
export function parseCompareArgs(args: string[]): Result<CompareArgs, string> {
  const flags = readFlags(args, { url: { type: 'string' }, threshold: { type: 'string' } });
  if (!flags.ok) return flags;
  const { values, name } = flags.value;
  const { width: widths, out, ...rest } = values;
  const result = compareSchema.safeParse({ name, ...rest, widths, out: out ?? 'screenshots' });
  return result.success ? ok(result.data) : err(firstIssue(result.error));
}

/** The files `compare` writes for one width. */
export interface ComparisonFiles {
  readonly design: string;
  readonly built: string;
  readonly diff: string;
  readonly sideBySide: string;
}

/** Where `compare` writes the pictures of one width: `<out>/<name>-<width>-*.png`. */
export function comparisonFiles(out: string, name: string, at: number): ComparisonFiles {
  const stem = path.join(out, `${name}-${at}`);
  return {
    design: `${stem}-design.png`,
    built: `${stem}-built.png`,
    diff: `${stem}-diff.png`,
    sideBySide: `${stem}-side-by-side.png`,
  };
}

/** The lines `compare` prints for one width: the verdict, the share, the sizes if they differ, the regions. */
export function formatComparison(
  at: number,
  comparison: Comparison,
  files: ComparisonFiles,
): string[] {
  const percent = (share: number) => `${(share * 100).toFixed(2)}%`;
  const { designSize, builtSize } = comparison;
  const lines = [
    `${at}px: ${comparison.pass ? 'pass' : 'FAIL'}  ${percent(comparison.share)} of the content differs (limit ${percent(comparison.threshold)})`,
  ];
  if (designSize.width !== builtSize.width || designSize.height !== builtSize.height) {
    lines.push(
      `  sizes differ: design ${designSize.width}x${designSize.height}, built ${builtSize.width}x${builtSize.height}`,
    );
  }
  for (const box of comparison.regions) {
    lines.push(`  region x=${box.x} y=${box.y} ${box.width}x${box.height} (${box.pixels} px)`);
  }
  lines.push(`  side by side: ${files.sideBySide}`);
  return lines;
}

/** Fails with the way to build it when the preview file is missing. */
function checkPreview(preview: string): Result<string, string> {
  if (/^(https?|file|data):/.test(preview) || existsSync(preview)) return ok(preview);
  return err(`There is no preview file at ${preview}. Build it with \`pnpm build:preview\`.`);
}

/** Loads a saved screen as the preview wants it. */
async function loadScreen(screensDir: string, name: string) {
  const loaded = await createFileStore({ dir: screensDir }).load(name);
  if (loaded.ok) {
    return ok({ name, spec: loaded.value.spec, version: loaded.value.version });
  }
  return err(loaded.error.message);
}

/** Writes a file, creating its folder. */
function write(file: string, bytes: Uint8Array): void {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, bytes);
}

/** Runs `screenshot`: writes the design picture of a saved screen. Returns the exit code. */
export async function runScreenshot(args: ScreenshotArgs): Promise<number> {
  const preview = checkPreview(args.preview);
  if (!preview.ok) return fail(preview.error);
  const screen = await loadScreen(args.screens, args.name);
  if (!screen.ok) return fail(screen.error);
  const browser = await openBrowser();
  if (!browser.ok) return fail(browser.error);
  try {
    const picture = await captureDesign(browser.value, {
      preview: preview.value,
      screen: screen.value,
      width: args.width,
    });
    if (!picture.ok) return fail(picture.error);
    const file = path.resolve(args.out ?? `${args.name}-${args.width}.png`);
    write(file, picture.value);
    console.log(`Wrote ${path.relative(process.cwd(), file) || file}`);
    return 0;
  } finally {
    await browser.value.close();
  }
}

/** Takes both pictures at one width, writes the four files and says how they compare. */
async function compareAt(
  browser: ScreenBrowser,
  args: CompareArgs,
  preview: string,
  screen: { name: string; spec: Spec; version: string },
  at: Width,
): Promise<Result<{ lines: string[]; pass: boolean }, string>> {
  const design = await captureDesign(browser, { preview, screen, width: at });
  if (!design.ok) return design;
  const built = await captureUrl(browser, args.url, at);
  if (!built.ok) return built;
  const comparison = compareImages(design.value, built.value, { threshold: args.threshold });
  const files = comparisonFiles(args.out, args.name, at);
  write(files.design, design.value);
  write(files.built, built.value);
  write(files.diff, comparison.diff);
  write(files.sideBySide, comparison.sideBySide);
  return ok({ lines: formatComparison(at, comparison, files), pass: comparison.pass });
}

/** Runs `compare`: pictures of the design and the built screen at each width. Returns the exit code. */
export async function runCompare(args: CompareArgs): Promise<number> {
  const preview = checkPreview(args.preview);
  if (!preview.ok) return fail(preview.error);
  const screen = await loadScreen(args.screens, args.name);
  if (!screen.ok) return fail(screen.error);
  const browser = await openBrowser();
  if (!browser.ok) return fail(browser.error);
  try {
    let allPass = true;
    for (const at of args.widths) {
      const done = await compareAt(browser.value, args, preview.value, screen.value, at);
      if (!done.ok) return fail(done.error);
      console.log(done.value.lines.join('\n'));
      allPass &&= done.value.pass;
    }
    return allPass ? 0 : 1;
  } finally {
    await browser.value.close();
  }
}

/** Prints a failure to stderr and returns the exit code. */
function fail(message: string): number {
  console.error(message);
  return 1;
}
