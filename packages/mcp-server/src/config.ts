import path from 'node:path';
import { parseArgs } from 'node:util';
import { err, ok, type Result } from '@screen-builder/catalog';
import { z } from 'zod';

export const USAGE =
  'Usage: screen-builder-mcp --catalog <catalogs/mantine@9.9.0> --screens <screens>';

/** Where the server reads from. Both paths are absolute. */
export interface Config {
  /** The folder holding `catalog.json`. */
  readonly catalogDir: string;
  /** The folder holding `<name>.screen.json` files. */
  readonly screensDir: string;
}

const Args = z.object({
  catalog: z.string({ error: '--catalog is required' }).min(1, '--catalog is required'),
  screens: z.string({ error: '--screens is required' }).min(1, '--screens is required'),
});

/** Reads the command line. Relative paths resolve against `cwd`. */
export function parseConfig(argv: readonly string[], cwd: string): Result<Config, string> {
  let values: Record<string, unknown>;
  try {
    ({ values } = parseArgs({
      args: [...argv],
      options: { catalog: { type: 'string' }, screens: { type: 'string' } },
    }));
  } catch (error) {
    return err(`${(error as Error).message}\n${USAGE}`);
  }
  const parsed = Args.safeParse(values);
  if (!parsed.success) {
    return err(`${parsed.error.issues.map((issue) => issue.message).join('; ')}\n${USAGE}`);
  }
  return ok({
    catalogDir: path.resolve(cwd, parsed.data.catalog),
    screensDir: path.resolve(cwd, parsed.data.screens),
  });
}
