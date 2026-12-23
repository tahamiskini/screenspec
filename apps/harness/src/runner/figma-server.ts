import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { type FigmaRecording, FigmaRecordingSchema, replay } from '../figma-recording.ts';
import { FIGMA_DIR } from './paths.ts';

/** Reads `figma/<screen>.json`. Throws when it is missing or not a recording. */
export async function loadRecording(screen: string, dir = FIGMA_DIR): Promise<FigmaRecording> {
  const file = path.join(dir, `${screen}.json`);
  const text = await readFile(file, 'utf8').catch(() => undefined);
  if (text === undefined) {
    throw new Error(`Screen ${screen} has no Figma recording: ${file} is missing (ADR 37).`);
  }
  const parsed = FigmaRecordingSchema.safeParse(JSON.parse(text));
  if (!parsed.success) throw new Error(`${file}: ${parsed.error.message}`);
  return parsed.data;
}

/** An MCP server that offers the recorded tools and gives the recorded answers. */
export function createFigmaServer(recording: FigmaRecording): McpServer {
  const { instructions, tools } = recording;
  const mcp = new McpServer(
    { name: 'figma', version: '1.0.0' },
    { capabilities: { tools: {} }, ...(instructions ? { instructions } : {}) },
  );
  // The low-level handlers, because the recorded schemas are JSON Schema and not Zod
  mcp.server.setRequestHandler(ListToolsRequestSchema, () => ({ tools }));
  mcp.server.setRequestHandler(CallToolRequestSchema, ({ params }) =>
    replay(recording, params.name, params.arguments ?? {}),
  );
  return mcp;
}
