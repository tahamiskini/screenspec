import type { IncomingMessage, ServerResponse } from 'node:http';
import type { ApiResponse } from '../src/dev-api.ts';
import { guardWrite } from './write-guard.ts';

/** Handles one API request: the method, the URL after the mount path, the parsed body and the headers. */
export type ApiHandler = (
  method: string,
  url: string,
  body: unknown,
  headers: IncomingMessage['headers'],
) => Promise<ApiResponse>;

/** The parsed JSON body, or undefined when it is empty or not JSON. */
async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(chunk as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return undefined;
  }
}

/**
 * A middleware for one family of dev API routes. A request that changes something must come from the
 * builder's own page (`guardWrite`, ADR 34 decision 8) before its body is read; the answer is JSON.
 * `onError` receives anything the handler throws, which is a bug and is answered with a 500.
 */
export function createApiMiddleware(
  handler: ApiHandler,
  onError: (error: unknown) => void,
): (req: IncomingMessage, res: ServerResponse) => void {
  return (req, res) => {
    const method = req.method ?? 'GET';
    const refused = guardWrite({
      method,
      origin: req.headers.origin,
      host: req.headers.host,
      contentType: req.headers['content-type'],
    });
    (refused
      ? Promise.resolve(refused)
      : readJson(req).then((body) => handler(method, req.url ?? '', body, req.headers))
    )
      .then(({ status, body }) => {
        res.statusCode = status;
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify(body));
      })
      .catch((error: unknown) => {
        onError(error);
        res.statusCode = 500;
        res.end(JSON.stringify({ message: 'Internal error, see the dev server log.' }));
      });
  };
}
