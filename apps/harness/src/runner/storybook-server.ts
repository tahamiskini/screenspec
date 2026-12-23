import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { Readable } from 'node:stream';
import { createStorybookMcpHandler } from '@storybook/mcp';
import { STORYBOOK_DIR } from './paths.ts';

/** The documentation server of a built Storybook, on this machine only. */
export interface StorybookServer {
  /** The MCP endpoint. */
  readonly url: string;
  close(): Promise<void>;
}

/**
 * Serves the documentation of a built Storybook over MCP with Storybook's own server, as an app team sees a
 * published Storybook: which components there are, their props and their stories. Throws when it is not built.
 */
export async function startStorybook(root = STORYBOOK_DIR): Promise<StorybookServer> {
  if (!existsSync(path.join(root, 'manifests/components.json'))) {
    throw new Error(
      `${root} has no component manifest. Run \`pnpm --filter @screen-builder/harness-storybook-mui build\`.`,
    );
  }
  const handle = await createStorybookMcpHandler({
    manifestProvider: async (_request, name) => {
      const file = path.resolve(root, name);
      if (!file.startsWith(`${root}${path.sep}`))
        throw new Error(`${name} is not in the Storybook`);
      return readFile(file, 'utf8');
    },
  });
  const server = createServer(async (request, response) => {
    try {
      const body = request.method === 'GET' ? undefined : Readable.toWeb(request);
      const answer = await handle(
        new Request(new URL(request.url ?? '/', 'http://127.0.0.1'), {
          method: request.method ?? 'GET',
          headers: request.headers as Record<string, string>,
          ...(body ? { body: body as ReadableStream, duplex: 'half' } : {}),
        } as RequestInit),
      );
      response.writeHead(answer.status, Object.fromEntries(answer.headers));
      if (answer.body) for await (const chunk of answer.body) response.write(chunk);
      response.end();
    } catch (error) {
      if (!response.headersSent) response.writeHead(500);
      response.end(String(error));
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}/mcp`,
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
