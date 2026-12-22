import { createFileStore } from '../file-store.ts';

/**
 * A program of its own that saves to a screens folder, as the MCP server does next to the builder. Started
 * with `fork(file, [dir])`; answers each {@link SaveRequest} with `saved` or the error's code.
 */
export interface SaveRequest {
  readonly name: string;
  readonly spec: unknown;
  readonly expectedVersion: string;
}

const store = createFileStore({ dir: process.argv[2] ?? '' });

process.on('message', async ({ name, spec, expectedVersion }: SaveRequest) => {
  const result = await store.save(name, spec, { expectedVersion });
  process.send?.(result.ok ? 'saved' : result.error.code);
});
process.send?.('ready');
