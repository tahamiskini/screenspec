import type { ScreensStore } from '@screen-builder/screens-store';

/** A response from the screens API, before it is written to HTTP. */
export interface ApiResponse {
  readonly status: number;
  readonly body: unknown;
}

const STATUS = {
  invalid_name: 400,
  not_found: 404,
  conflict: 409,
  invalid_json: 422,
  invalid_shape: 422,
  busy: 503,
};

/** What a PUT requires of the file on disk, from the `If-Match` and `If-None-Match: *` headers. */
export interface SaveConditions {
  /** The version the client loaded: the save is refused (409) when the file has another. */
  readonly ifMatch?: string;
  /** The save is refused (409) when the screen already exists. */
  readonly createOnly?: boolean;
}

/**
 * Handles `/api/screens` requests (DESIGN.md §11). `path` is the part after `/api/screens`, e.g. "" or
 * "/login". `body` is the parsed JSON body of a PUT, or undefined when it was not valid JSON. A PUT without
 * `conditions` overwrites.
 */
export async function handleScreens(
  store: ScreensStore,
  method: string,
  path: string,
  body: unknown,
  conditions: SaveConditions = {},
): Promise<ApiResponse> {
  const name = decodeURIComponent(path.replace(/^\/+/, '').replace(/\/+$/, ''));
  if (name === '') {
    return method === 'GET'
      ? { status: 200, body: await store.list() }
      : { status: 405, body: { message: 'Use GET to list screens.' } };
  }
  if (method === 'GET') {
    const loaded = await store.load(name);
    return loaded.ok
      ? { status: 200, body: loaded.value }
      : { status: STATUS[loaded.error.code], body: loaded.error };
  }
  if (method === 'PUT') {
    if (body === undefined) {
      return { status: 400, body: { code: 'invalid_json', message: 'The body must be JSON.' } };
    }
    const saved = await store.save(name, body, {
      ...(conditions.ifMatch !== undefined && { expectedVersion: conditions.ifMatch }),
      ...(conditions.createOnly && { createOnly: true }),
    });
    return saved.ok
      ? { status: 200, body: saved.value }
      : { status: STATUS[saved.error.code], body: saved.error };
  }
  return { status: 405, body: { message: `${method} is not supported.` } };
}
