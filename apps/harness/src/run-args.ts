import { parseArgs } from 'node:util';
import { err, ok, type Result } from '@screen-builder/catalog';
import { z } from 'zod';
import { CONDITIONS, DEFAULT_CONDITIONS } from './run-record.ts';

/** The screens a run covers when `--screens` is not given. */
export const DEFAULT_SCREENS = [
  'login',
  'team-members',
  'project-dashboard',
  'shadcn-login',
  'shadcn-settings',
  'mui-login',
  'mui-settings',
];

/** The model a run uses when `--model` is not given (ADR 31). */
export const DEFAULT_MODEL = 'claude-sonnet-5-5';

/** Help text for the command line. */
export const USAGE = `Usage:
  pnpm harness run [--screens a,b] [--conditions mcp,baseline] [--repeats 3] [--model ${DEFAULT_MODEL}]
                   [--max-turns 40] [--timeout-min 10]
                   [--out harness-results/<date>] [--fake-agent] [--yes]
                   (baseline needs Chromium and \`pnpm build:preview\`)
                   (more conditions, ADR 37: mcp-spec, our server without ready-made TSX, and figma-storybook, which
                    needs the MUI Storybook built and a recording of each Figma frame)
  pnpm harness report [--out harness-results/<date>]
  pnpm harness rescore [--out harness-results/<date>]   score the saved Screen.tsx files again, no rebuild
  pnpm harness visual [--out harness-results/<date>]    build each saved Screen.tsx and add its visual score
                                                        (needs Chromium and \`pnpm build:preview\`)`;

const list = (value: string) =>
  value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '');

const Screens = z
  .string()
  .transform(list)
  .pipe(
    z
      .array(z.string().regex(/^[a-z0-9][a-z0-9-]*$/, 'a screen name like "team-members"'))
      .min(1, '--screens needs at least one name'),
  );

const Conditions = z
  .string()
  .transform(list)
  .pipe(
    z
      .array(z.enum(CONDITIONS))
      .min(1, `--conditions needs one or more of ${CONDITIONS.join(', ')}`),
  );

const RunArgsSchema = z.object({
  screens: Screens.default([...DEFAULT_SCREENS]),
  conditions: Conditions.default([...DEFAULT_CONDITIONS]),
  repeats: z.coerce.number().int().min(1).max(20).default(3),
  model: z.string().min(1).default(DEFAULT_MODEL),
  maxTurns: z.coerce.number().int().min(1).max(200).default(40),
  timeoutMin: z.coerce.number().positive().max(120).default(10),
  out: z.string().min(1).optional(),
  fakeAgent: z.boolean().default(false),
  yes: z.boolean().default(false),
});

/** The options of `pnpm harness run`, validated, with defaults. */
export interface RunOptions {
  readonly screens: readonly string[];
  readonly conditions: readonly (typeof CONDITIONS)[number][];
  readonly repeats: number;
  readonly model: string;
  readonly maxTurns: number;
  readonly timeoutMin: number;
  /** Where results go; `harness-results/<date>` when not given. */
  readonly out: string;
  readonly fakeAgent: boolean;
  readonly yes: boolean;
}

function flags(args: readonly string[]): Result<Record<string, unknown>, string> {
  try {
    const { values } = parseArgs({
      args: [...args],
      options: {
        screens: { type: 'string' },
        conditions: { type: 'string' },
        repeats: { type: 'string' },
        model: { type: 'string' },
        'max-turns': { type: 'string' },
        'timeout-min': { type: 'string' },
        out: { type: 'string' },
        'fake-agent': { type: 'boolean' },
        yes: { type: 'boolean' },
      },
    });
    return ok(
      Object.fromEntries(
        Object.entries(values).map(([key, value]) => [
          key.replace(/-(\w)/g, (_, letter: string) => letter.toUpperCase()),
          value,
        ]),
      ),
    );
  } catch (error) {
    return err(`${(error as Error).message}\n${USAGE}`);
  }
}

/** Reads the arguments after `run`. `today` (YYYY-MM-DD) names the default output folder. */
export function parseRunArgs(args: readonly string[], today: string): Result<RunOptions, string> {
  const values = flags(args);
  if (!values.ok) return values;
  const parsed = RunArgsSchema.safeParse(values.value);
  if (!parsed.success) {
    const problems = parsed.error.issues.map(
      (issue) => `--${issue.path.join('.')}: ${issue.message}`,
    );
    return err(`${problems.join('\n')}\n${USAGE}`);
  }
  return ok({ ...parsed.data, out: parsed.data.out ?? `harness-results/${today}` });
}

/** Reads the arguments after `report`, `rescore` or `visual`. */
export function parseReportArgs(args: readonly string[], today: string): Result<string, string> {
  const values = flags(args);
  if (!values.ok) return values;
  const out = values.value.out;
  return ok(typeof out === 'string' && out !== '' ? out : `harness-results/${today}`);
}
