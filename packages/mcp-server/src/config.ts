import path from 'node:path';
import { parseArgs } from 'node:util';
import { err, ok, type Result } from '@screen-builder/catalog';
import { z } from 'zod';

export const USAGE =
  'Usage: screen-builder-mcp --catalogs <catalogs> --screens <screens> [--allow-writes] [--preview <preview.html> [--browser]]\n   or: screen-builder-mcp --catalog <catalogs/mantine@9.9.0> --screens <screens> [--allow-writes] [--preview <preview.html> [--browser]]';

/** Where the server reads from. All paths are absolute. */
export interface Config {
  /** A folder of catalog folders (`--catalogs`): every catalog in it is served. */
  readonly catalogsDir?: string;
  /** One catalog folder holding `catalog.json` (`--catalog`): only this one is served. */
  readonly catalogDir?: string;
  /** The folder holding `<name>.screen.json` files. */
  readonly screensDir: string;
  /** `--allow-writes`: also offer `save_screen` and `edit_screen`. Off by default. */
  readonly allowWrites: boolean;
  /** `--preview`: the built preview page (`pnpm build:preview`). With it the server offers `preview_screen`. */
  readonly previewFile?: string;
  /** `--browser`: also offer `screenshot_screen` and `compare_screen` (ADR 35). Needs `--preview` and Chromium. */
  readonly browser: boolean;
}

const Args = z
  .object({
    catalogs: z.string().min(1, '--catalogs needs a folder').optional(),
    catalog: z.string().min(1, '--catalog needs a folder').optional(),
    screens: z.string({ error: '--screens is required' }).min(1, '--screens is required'),
    'allow-writes': z.boolean().default(false),
    preview: z.string().min(1, '--preview needs a file').optional(),
    browser: z.boolean().default(false),
  })
  .refine((args) => args.catalogs !== undefined || args.catalog !== undefined, {
    message: '--catalogs (or --catalog) is required',
  })
  .refine((args) => args.catalogs === undefined || args.catalog === undefined, {
    message: 'Use either --catalogs or --catalog, not both',
  })
  .refine((args) => !args.browser || args.preview !== undefined, {
    message:
      '--browser needs --preview <preview.html>: the screenshots are taken from the preview file (pnpm build:preview)',
  });

/** Reads the command line. Relative paths resolve against `cwd`. */
export function parseConfig(argv: readonly string[], cwd: string): Result<Config, string> {
  let values: Record<string, unknown>;
  try {
    ({ values } = parseArgs({
      args: [...argv],
      options: {
        catalogs: { type: 'string' },
        catalog: { type: 'string' },
        screens: { type: 'string' },
        'allow-writes': { type: 'boolean' },
        preview: { type: 'string' },
        browser: { type: 'boolean' },
      },
    }));
  } catch (error) {
    return err(`${(error as Error).message}\n${USAGE}`);
  }
  const parsed = Args.safeParse(values);
  if (!parsed.success) {
    return err(`${parsed.error.issues.map((issue) => issue.message).join('; ')}\n${USAGE}`);
  }
  const { catalogs, catalog, screens, 'allow-writes': allowWrites, preview, browser } = parsed.data;
  return ok({
    ...(catalogs !== undefined ? { catalogsDir: path.resolve(cwd, catalogs) } : {}),
    ...(catalog !== undefined ? { catalogDir: path.resolve(cwd, catalog) } : {}),
    screensDir: path.resolve(cwd, screens),
    allowWrites,
    browser,
    ...(preview !== undefined ? { previewFile: path.resolve(cwd, preview) } : {}),
  });
}
