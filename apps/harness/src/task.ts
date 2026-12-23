import type { PageStep } from '@screen-builder/screenshot';
import { z } from 'zod';
import type { Condition } from './run-record.ts';

const text = z.string().min(1);

const Step = z.union([
  z.strictObject({ fill: text, with: z.string() }),
  z.strictObject({ click: text }),
  z.strictObject({ expectText: text }),
  z.strictObject({ expectValue: text, is: z.string() }),
  z.strictObject({ expectEnabled: text }),
  z.strictObject({ expectDisabled: text }),
]) satisfies z.ZodType<PageStep>;

/** A task's `task.json` (ADR 37, decision 3). */
export const TaskFileSchema = z.strictObject({
  /** What the visual check compares with: the saved screen, or the task's `Reference.tsx`. */
  target: z.enum(['screen', 'reference']).default('screen'),
  /** Things the built app must do, each on a fresh page. */
  behaviour: z.array(z.strictObject({ name: text, steps: z.array(Step).min(1) })).default([]),
});

/** What a run needs to know beyond the saved screen. A screen without a task folder has the defaults. */
export interface Task extends z.infer<typeof TaskFileSchema> {
  /** Added to the prompt of every condition. */
  readonly note?: string;
  /** The page the agent starts from; without it the agent starts from an empty screen. */
  readonly start?: string;
  /** A correct answer by hand. */
  readonly reference?: string;
}

/** The task of a screen that only has to be built. */
export const PLAIN_TASK: Task = { target: 'screen', behaviour: [] };

/**
 * The prompt of a run: nothing but the task (ADR 31, decision 2), the same for every condition except for
 * the Figma link, which is how a person points an agent at a Figma design.
 */
export function promptFor(
  screen: string,
  { task = PLAIN_TASK, figmaUrl }: { readonly task?: Task; readonly figmaUrl?: string } = {},
): string {
  return [
    task.start === undefined
      ? `Implement the \`${screen}\` screen as \`src/Screen.tsx\`.`
      : `The design of the \`${screen}\` screen has changed. Update \`src/Screen.tsx\` to match the new design, and keep everything the page does working.`,
    ...(figmaUrl === undefined ? [] : [`The design in Figma: ${figmaUrl}`]),
    ...(task.note === undefined ? [] : [task.note]),
  ].join('\n\n');
}

/** Whether a condition reads the saved screen from our MCP server. */
export function usesScreenBuilder(condition: Condition): boolean {
  return condition === 'mcp' || condition === 'mcp-spec';
}
