import { err, ok, type Result } from '@screen-builder/catalog';
import { checkShape, type Spec } from '@screen-builder/spec';

/** What the `preview_screen` tool returns in `structuredContent` (ADR 33). */
export interface PreviewedScreen {
  readonly name: string;
  readonly spec: Spec;
  readonly version: string;
}

/** The part of an MCP tool result the preview reads. */
export interface ToolResult {
  readonly isError?: boolean;
  readonly content?: readonly { readonly type: string; readonly text?: string }[];
  readonly structuredContent?: unknown;
}

/** The screen in a `preview_screen` result, or a message for the reader when the result isn't one. */
export function readScreen(result: ToolResult): Result<PreviewedScreen, string> {
  if (result.isError) {
    const text = result.content?.find((part) => part.type === 'text')?.text;
    return err(text ?? 'The tool returned an error.');
  }
  const data = result.structuredContent;
  if (typeof data !== 'object' || data === null) {
    return err('The tool result has no screen in it. Is this the preview_screen tool?');
  }
  const { name, spec, version } = data as Record<string, unknown>;
  if (typeof name !== 'string' || typeof version !== 'string') {
    return err('The tool result has no screen name and version.');
  }
  const issues = checkShape(spec);
  if (issues.length > 0) {
    return err(`The screen is not a valid spec: ${issues[0]?.path} ${issues[0]?.message}`);
  }
  return ok({ name, spec: spec as Spec, version });
}
