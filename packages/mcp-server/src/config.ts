import path from 'node:path';
import { parseArgs } from 'node:util';
import { err, ok, type Result } from '@screen-builder/catalog';
import { z } from 'zod';

export const USAGE =
  'Usage: screen-builder-mcp --catalogs <catalogs> --screens <screens>\n   or: screen-builder-mcp --catalog <catalogs/mantine@9.9.0> --screens <screens>';

/** Where the server reads from. All paths are absolute. */
export interface Config {
  /** A folder of catalog folders (`--catalogs`): every catalog in it is served. */
  readonly catalogsDir?: string;
  /** One catalog folder holding `catalog.json` (`--catalog`): only this one is served. */
  readonly catalogDir?: string;
  /** The folder holding `<name>.screen.json` files. */
  readonly screensDir: string;
}

const Args = z
  .object({
    catalogs: z.string().min(1, '--catalogs needs a folder').optional(),
    catalog: z.string().min(1, '--catalog needs a folder').optional(),
    screens: z.string({ error: '--screens is required' }).min(1, '--screens is required'),
  })
  .refine((args) => args.catalogs !== undefined || args.catalog !== undefined, {
    message: '--catalogs (or --catalog) is required',
  })
  .refine((args) => args.catalogs === undefined || args.catalog === undefined, {
    message: 'Use either --catalogs or --catalog, not both',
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
      },
    }));
  } catch (error) {
    return err(`${(error as Error).message}\n${USAGE}`);
  }
  const parsed = Args.safeParse(values);
  if (!parsed.success) {
    return err(`${parsed.error.issues.map((issue) => issue.message).join('; ')}\n${USAGE}`);
  }
  const { catalogs, catalog, screens } = parsed.data;
  return ok({
    ...(catalogs !== undefined ? { catalogsDir: path.resolve(cwd, catalogs) } : {}),
    ...(catalog !== undefined ? { catalogDir: path.resolve(cwd, catalog) } : {}),
    screensDir: path.resolve(cwd, screens),
  });
}
