import { appendFile, readFile, writeFile } from 'node:fs/promises';
import type { McpServerConfig, SDKUserMessage } from '@anthropic-ai/claude-agent-sdk';
import { BLOCKED_TOOLS, BUILTIN_TOOLS, decideToolUse, preToolUseOutput } from '../tool-policy.ts';

/** What one agent run needs. */
export interface AgentInput {
  readonly cwd: string;
  /** What the agent is asked, from `promptFor`. */
  readonly prompt: string;
  readonly model: string;
  readonly maxTurns: number;
  readonly timeoutMs: number;
  /** The run's MCP servers by name; the agent may use all of their tools. */
  readonly servers: Readonly<Record<string, McpServerConfig>>;
  /** Refuse ready-made TSX from our server (ADR 37). */
  readonly noTsx: boolean;
  /** The baseline's screenshot, sent as an image before the text. */
  readonly screenshot?: string;
  /** Every SDK message is appended here, one JSON line each. */
  readonly transcript: string;
}

/** What the agent run reports, from the SDK's result message. */
export interface AgentOutcome {
  readonly status: 'ok' | 'agent-error' | 'timeout';
  readonly error?: string;
  readonly costUsd: number;
  readonly turns: number;
  readonly durationMs: number;
}

async function userMessage(input: AgentInput): Promise<SDKUserMessage> {
  const text = input.prompt;
  const content = input.screenshot
    ? [
        {
          type: 'image' as const,
          source: {
            type: 'base64' as const,
            media_type: 'image/png' as const,
            data: (await readFile(input.screenshot)).toString('base64'),
          },
        },
        { type: 'text' as const, text },
      ]
    : text;
  return { type: 'user', message: { role: 'user', content }, parent_tool_use_id: null };
}

/**
 * Runs one agent with the Claude Agent SDK, in `input.cwd`, with the user's own settings, memory and
 * CLAUDE.md left out, only file tools and the two npm scripts (enforced by a `PreToolUse` hook), and no web or subagents. This costs money:
 * only the real run calls it.
 */
export async function runAgent(input: AgentInput): Promise<AgentOutcome> {
  const { query } = await import('@anthropic-ai/claude-agent-sdk');
  const abortController = new AbortController();
  const timer = setTimeout(() => abortController.abort(), input.timeoutMs);
  const started = Date.now();
  await writeFile(input.transcript, '');
  const first = await userMessage(input);
  const policy = { servers: Object.keys(input.servers), noTsx: input.noTsx };

  const session = query({
    prompt: (async function* () {
      yield first;
    })(),
    options: {
      cwd: input.cwd,
      model: input.model,
      maxTurns: input.maxTurns,
      abortController,
      settingSources: [],
      settings: { autoMemoryEnabled: false },
      strictMcpConfig: true,
      persistSession: false,
      tools: [...BUILTIN_TOOLS],
      disallowedTools: [...BLOCKED_TOOLS],
      permissionMode: 'default',
      // The hook is what enforces the policy: it runs for every tool call, including the read-only ones
      // Claude Code never sends to `canUseTool`. `canUseTool` stays as a second check for calls the hook
      // let through to a prompt; both read the same `decideToolUse`.
      hooks: {
        PreToolUse: [
          {
            onFailure: 'block',
            hooks: [
              async (hookInput) => {
                if (hookInput.hook_event_name !== 'PreToolUse') return {};
                const toolInput =
                  typeof hookInput.tool_input === 'object' && hookInput.tool_input !== null
                    ? (hookInput.tool_input as Record<string, unknown>)
                    : {};
                return preToolUseOutput(
                  decideToolUse(hookInput.tool_name, toolInput, input.cwd, policy),
                );
              },
            ],
          },
        ],
      },
      canUseTool: async (name, toolInput) => {
        const decision = decideToolUse(name, toolInput, input.cwd, policy);
        return decision.allow
          ? { behavior: 'allow', updatedInput: toolInput }
          : { behavior: 'deny', message: decision.message };
      },
      mcpServers: { ...input.servers },
    },
  });

  let outcome: AgentOutcome | undefined;
  try {
    for await (const message of session) {
      await appendFile(input.transcript, `${JSON.stringify(message)}\n`);
      if (message.type === 'result') {
        const ok = message.subtype === 'success' && !message.is_error;
        outcome = {
          status: ok ? 'ok' : 'agent-error',
          ...(ok ? {} : { error: message.subtype }),
          costUsd: message.total_cost_usd,
          turns: message.num_turns,
          durationMs: message.duration_ms,
        };
      }
    }
  } catch (error) {
    const timedOut = abortController.signal.aborted;
    return {
      status: timedOut ? 'timeout' : 'agent-error',
      error: timedOut ? 'timed out' : String(error),
      costUsd: outcome?.costUsd ?? 0,
      turns: outcome?.turns ?? 0,
      durationMs: Date.now() - started,
    };
  } finally {
    clearTimeout(timer);
    session.close();
  }
  if (abortController.signal.aborted) {
    return { ...(outcome ?? emptyOutcome(started)), status: 'timeout', error: 'timed out' };
  }
  return outcome ?? { ...emptyOutcome(started), status: 'agent-error', error: 'no result message' };
}

function emptyOutcome(started: number): AgentOutcome {
  return { status: 'agent-error', costUsd: 0, turns: 0, durationMs: Date.now() - started };
}
