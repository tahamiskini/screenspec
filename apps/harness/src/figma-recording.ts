import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';

/** What Figma's MCP server answered for one screen, saved once and replayed in every run (ADR 37, decision 4). */
export const FigmaRecordingSchema = z.object({
  /** The link a person would paste: `https://www.figma.com/design/<key>/<name>?node-id=1-2`. */
  url: z.url(),
  /** The server's own instructions, when it has some. */
  instructions: z.string().optional(),
  /** The read tools, as the server lists them. */
  tools: z
    .array(
      z.object({
        name: z.string().min(1),
        description: z.string().optional(),
        inputSchema: z.looseObject({ type: z.literal('object') }),
      }),
    )
    .min(1),
  answers: z
    .array(
      z.object({
        tool: z.string().min(1),
        /** The node that was asked for, `1:2` or `1-2`. Absent means the answer doesn't depend on a node. */
        nodeId: z.string().optional(),
        content: z.array(z.looseObject({ type: z.string() })).min(1),
      }),
    )
    .min(1),
});

/** A parsed recording. */
export type FigmaRecording = z.infer<typeof FigmaRecordingSchema>;

const node = (id: unknown) => (typeof id === 'string' ? id.replaceAll('-', ':') : undefined);

/** The node a Figma link points at, as `1:2`. */
export function nodeOfUrl(url: string): string | undefined {
  return node(new URL(url).searchParams.get('node-id') ?? undefined);
}

/**
 * The recorded answer to a call. A call without a node means the linked frame. A node that was not recorded
 * is an error the agent can read, never a guess.
 */
export function replay(
  recording: FigmaRecording,
  tool: string,
  args: Readonly<Record<string, unknown>>,
): CallToolResult {
  const asked = node(args.nodeId) ?? nodeOfUrl(recording.url);
  const answers = recording.answers.filter((answer) => answer.tool === tool);
  const answer =
    answers.find(({ nodeId }) => nodeId !== undefined && node(nodeId) === asked) ??
    answers.find(({ nodeId }) => nodeId === undefined);
  if (answer) return { content: answer.content as CallToolResult['content'] };
  const known = answers.map(({ nodeId }) => nodeId).join(', ');
  return {
    isError: true,
    content: [
      {
        type: 'text',
        text: known
          ? `Node ${asked} can't be read here. Nodes that can: ${known}.`
          : `${tool} is not available for this file.`,
      },
    ],
  };
}
