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

/** What an agent may use besides its own files. */
export interface ToolPolicy {
  /** The names of the run's MCP servers. */
  readonly servers: readonly string[];
  /** Refuse `get_screen` with `format: "tsx"`: the agent has to write the code itself (ADR 37). */
  readonly noTsx?: boolean;
}

const DEFAULT_POLICY: ToolPolicy = { servers: [MCP_SERVER_NAME] };

const FILE_TOOLS = new Set(['Read', 'Write', 'Edit', 'Glob', 'Grep']);
const SCRIPT = /^npm run (typecheck|build)$/;

function inside(cwd: string, target: string): boolean {
  if (target.startsWith('~')) return false;
  const relative = path.relative(cwd, path.resolve(cwd, target));
  return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

/** Whether a glob could reach outside the folder: an absolute or `~` path, or a `..` segment. */
function globEscapes(glob: string): boolean {
  return (
    path.isAbsolute(glob) ||
    glob.startsWith('~') ||
    glob.split(/[\\/]/).some((part) => part === '..')
  );
}

/**
 * Whether the agent may use a tool with this input: files only inside the run's folder, Bash only for
 * `npm run typecheck` and `npm run build`, and the tools of the run's MCP servers.
 */
export function decideToolUse(
  toolName: string,
  input: Readonly<Record<string, unknown>>,
  cwd: string,
  policy: ToolPolicy = DEFAULT_POLICY,
): ToolDecision {
  if (policy.servers.some((server) => toolName.startsWith(`mcp__${server}__`))) {
    return policy.noTsx && input.format === 'tsx'
      ? { allow: false, message: 'The "tsx" format is not available. Use "json" or "markdown".' }
      : { allow: true };
  }
  if (toolName === 'Bash') {
    const command = typeof input.command === 'string' ? input.command.trim() : '';
    return SCRIPT.test(command)
      ? { allow: true }
      : { allow: false, message: 'Bash may only run `npm run typecheck` and `npm run build`.' };
  }
  if (FILE_TOOLS.has(toolName)) {
    // `Read`, `Grep` and `Glob` default to the run's folder when they get no path.
    const targets = [input.file_path, input.path].filter(
      (value): value is string => typeof value === 'string',
    );
    const globs = [
      toolName === 'Glob' ? input.pattern : undefined,
      toolName === 'Grep' ? input.glob : undefined,
    ].filter((value): value is string => typeof value === 'string');
    const outside = targets.some((target) => !inside(cwd, target)) || globs.some(globEscapes);
    return outside
      ? { allow: false, message: 'Files outside the project folder are off limits.' }
      : { allow: true };
  }
  return { allow: false, message: `${toolName} is not available in this task.` };
}

/** What a `PreToolUse` hook returns to the SDK: allow the call, or deny it with a reason the agent sees. */
export interface PreToolUseOutput {
  readonly hookSpecificOutput: {
    readonly hookEventName: 'PreToolUse';
    readonly permissionDecision: 'allow' | 'deny';
    readonly permissionDecisionReason?: string;
  };
}

/** Turns a {@link ToolDecision} into the output of a `PreToolUse` hook. */
export function preToolUseOutput(decision: ToolDecision): PreToolUseOutput {
  return {
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      ...(decision.allow
        ? { permissionDecision: 'allow' as const }
        : { permissionDecision: 'deny' as const, permissionDecisionReason: decision.message }),
    },
  };
}
