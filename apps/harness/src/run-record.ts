import { z } from 'zod';

/**
 * The ways a run can be set up (ADR 31, decision 3, and ADR 37): our MCP server, a screenshot, our MCP
 * server without ready-made TSX, and Figma's and Storybook's MCP servers.
 */
export const CONDITIONS = ['mcp', 'baseline', 'mcp-spec', 'figma-storybook'] as const;

/** What a run set covers when `--conditions` is not given. */
export const DEFAULT_CONDITIONS = [
  'mcp',
  'baseline',
] as const satisfies readonly (typeof CONDITIONS)[number][];

/** One of {@link CONDITIONS}. */
export type Condition = (typeof CONDITIONS)[number];

/** How a run ended: `ok` is a finished agent, the others are recorded failures. */
export const RUN_STATUSES = ['ok', 'agent-error', 'timeout', 'crash'] as const;

/** One of {@link RUN_STATUSES}. */
export type RunStatus = (typeof RUN_STATUSES)[number];

const Score = z.number().min(0).max(100);

/**
 * The visual check of a run (ADR 35): the built app against the saved screen, taken in headless Chromium.
 * Optional: older records, runs of a design system with no template or no Chromium, and runs that did not
 * build have none.
 */
export const VisualSchema = z.object({
  /** Differing pixels over the content area, 0 to 1 (see `compareImages`). */
  share: z.number().min(0).max(1),
  /** `share` is at or below the threshold. */
  pass: z.boolean(),
  /** How many regions of difference were found. */
  regions: z.number().int().min(0),
  /** The box of the largest region over the content area, 0 to 1. Records from before ADR 37 have none. */
  largest: z.number().min(0).max(1).optional(),
  /** The page width of the pictures, in pixels. */
  width: z.number().int().positive(),
});

/** One run's {@link VisualSchema}. */
export type Visual = z.infer<typeof VisualSchema>;

/** What a run saves as `run.json`, and what the report reads back. Scores are 0 when the build failed. */
export const RunRecordSchema = z.object({
  id: z.string().min(1),
  screen: z.string().min(1),
  condition: z.enum(CONDITIONS),
  repeat: z.number().int().min(1),
  designSystem: z.string(),
  model: z.string(),
  fakeAgent: z.boolean(),
  startedAt: z.string(),
  status: z.enum(RUN_STATUSES),
  error: z.string().optional(),
  costUsd: z.number().min(0),
  turns: z.number().int().min(0),
  durationMs: z.number().min(0),
  /** `typecheck` and `build` both passed, as the runner ran them after the agent finished. */
  built: z.boolean(),
  scores: z.object({
    components: Score,
    props: Score,
    invalidProps: Score,
    spacing: Score,
  }),
  /** Components and props the code used that the design system has but the catalog lacks. Informational. */
  offCatalog: z.number().int().min(0).default(0),
  visual: VisualSchema.optional(),
  /** How many of the task's behaviour checks passed in the built app (ADR 37). Only for tasks that have some. */
  behaviour: z
    .object({
      passed: z.number().int().min(0),
      total: z.number().int().positive(),
      /** One line per failed check. */
      failures: z.array(z.string()).default([]),
    })
    .optional(),
});

/** A run's `run.json`. */
export type RunRecord = z.infer<typeof RunRecordSchema>;

/** The four scores a record carries. */
export type ScoreName = keyof RunRecord['scores'];

/** The score names in report order. */
export const SCORE_NAMES: readonly ScoreName[] = ['components', 'props', 'invalidProps', 'spacing'];
