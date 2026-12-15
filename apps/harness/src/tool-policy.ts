import path from 'node:path';

/** The MCP server's name in the run's `mcpServers`, as its tools are prefixed: `mcp__screen-builder__*`. */
export const MCP_SERVER_NAME = 'screen-builder';

/** The built-in tools an agent in a run may use. */
export const BUILTIN_TOOLS = ['Read', 'Write', 'Edit', 'Glob', 'Grep', 'Bash'] as const;

/** Built-in tools turned off outright, so a run never reaches the web or starts subagents. */
export const BLOCKED_TOOLS = ['WebFetch', 'WebSearch', 'Agent', 'Task'] as const;

/** The result of {@link decideToolUse}. */
export type ToolDecision =
  | { readonly allow: true }
  | { readonly allow: false; readonly message: string };

const FILE_TOOLS = new Set(['Read', 'Write', 'Edit', 'Glob', 'Grep']);
const SCRIPT = /^npm run (typecheck|build)$/;

function inside(cwd: string, target: string): boolean {
  const relative = path.relative(cwd, path.resolve(cwd, target));
  return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

/**
 * Whether the agent may use a tool with this input: files only inside the run's folder, Bash only for
 * `npm run typecheck` and `npm run build`, and the screen-builder MCP server's tools.
 */
export function decideToolUse(
  toolName: string,
  input: Readonly<Record<string, unknown>>,
  cwd: string,
): ToolDecision {
  if (toolName.startsWith(`mcp__${MCP_SERVER_NAME}__`)) return { allow: true };
  if (toolName === 'Bash') {
    const command = typeof input.command === 'string' ? input.command.trim() : '';
    return SCRIPT.test(command)
      ? { allow: true }
      : { allow: false, message: 'Bash may only run `npm run typecheck` and `npm run build`.' };
  }
  if (FILE_TOOLS.has(toolName)) {
    const targets = [input.file_path, input.path].filter(
      (value): value is string => typeof value === 'string',
    );
    const pattern = typeof input.pattern === 'string' ? input.pattern : '';
    const outside =
      targets.some((target) => !inside(cwd, target)) ||
      (toolName === 'Glob' && (pattern.includes('..') || path.isAbsolute(pattern)));
    return outside
      ? { allow: false, message: 'Files outside the project folder are off limits.' }
      : { allow: true };
  }
  return { allow: false, message: `${toolName} is not available in this task.` };
}
