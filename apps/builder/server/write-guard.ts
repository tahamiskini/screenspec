import type { ApiResponse } from '../src/dev-api.ts';

/** The parts of a request the guard looks at, as Node gives them (header values may be absent). */
export interface GuardedRequest {
  readonly method: string;
  readonly origin?: string | undefined;
  readonly host?: string | undefined;
  readonly contentType?: string | undefined;
}

const SAFE_METHODS = new Set(['GET', 'HEAD']);

function forbidden(message: string): ApiResponse {
  return { status: 403, body: { code: 'forbidden', message } };
}

/**
 * Refuses a request that changes something unless it came from the builder itself (ADR 34 decision 8): it
 * must be sent as `application/json`, which a plain HTML form can't do, and its `Origin` must be the dev
 * server's own (the request's `Host`), so another web page open in the same browser can't call the API. A
 * missing `Origin` is refused too: browsers always send one on a write, and only a script that isn't a
 * page (curl) doesn't. Returns the refusal, or undefined to let the request through. `GET` and `HEAD`
 * are never refused, since no page can read their answers across origins.
 */
export function guardWrite(request: GuardedRequest): ApiResponse | undefined {
  if (SAFE_METHODS.has(request.method.toUpperCase())) return undefined;
  if (!/^application\/json\s*(?:;|$)/i.test(request.contentType ?? '')) {
    return forbidden('Writes must be sent with Content-Type: application/json.');
  }
  if (!request.origin) {
    return forbidden('Writes must come from the builder page: the request has no Origin.');
  }
  let origin: string;
  try {
    origin = new URL(request.origin).host;
  } catch {
    return forbidden(`The request's Origin (${request.origin}) is not a web address.`);
  }
  if (!request.host || origin !== request.host) {
    return forbidden(`Writes are only accepted from this server's own pages, not from ${origin}.`);
  }
  return undefined;
}
