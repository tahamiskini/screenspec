import type { McpServerConfig } from '@anthropic-ai/claude-agent-sdk';
import type { FigmaRecording } from '../figma-recording.ts';
import type { Condition } from '../run-record.ts';
import { usesScreenBuilder } from '../task.ts';
import { MCP_SERVER_NAME } from '../tool-policy.ts';
import { createFigmaServer } from './figma-server.ts';
import { MCP_MAIN } from './paths.ts';

/** Where our MCP server finds what it serves. */
export interface McpFolders {
  readonly catalogs: string;
  /** A folder holding copies of only the screens of this run set. */
  readonly screens: string;
}

/** What the `figma-storybook` condition reads. */
export interface FigmaStorybook {
  /** The Storybook documentation server's MCP endpoint. */
  readonly storybookUrl: string;
  /** Recordings by screen name. */
  readonly recordings: ReadonlyMap<string, FigmaRecording>;
}

/** The MCP servers one run gets, by the name its tools are prefixed with. */
export function serversFor(
  condition: Condition,
  screen: string,
  { mcp, figma }: { readonly mcp: McpFolders; readonly figma?: FigmaStorybook },
): Record<string, McpServerConfig> {
  if (usesScreenBuilder(condition)) {
    return {
      [MCP_SERVER_NAME]: {
        type: 'stdio',
        command: process.execPath,
        args: [MCP_MAIN, '--catalogs', mcp.catalogs, '--screens', mcp.screens],
      },
    };
  }
  if (condition === 'figma-storybook') {
    const recording = figma?.recordings.get(screen);
    if (!figma || !recording) throw new Error(`Screen ${screen} has no Figma recording`);
    return {
      figma: { type: 'sdk', name: 'figma', instance: createFigmaServer(recording) },
      storybook: { type: 'http', url: figma.storybookUrl },
    };
  }
  return {};
}
