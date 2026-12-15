import type { SavedScreen, ScreenSummary, StoreError } from '@screen-builder/screens-store/browser';
import type { Spec, SpecIssue } from '@screen-builder/spec';

/**
 * What a save requires of the file on disk: still the version the editor loaded, or not there yet. Sent as
 * `If-Match` and `If-None-Match: *`, so a save never overwrites a change the editor hasn't seen.
 */
export type SaveCondition = { readonly version: string } | { readonly createOnly: true };

/** The browser side of the dev API in `dev-api.ts`. */
export const api = {
  list: () => request<ScreenSummary[]>('GET', ''),
  load: (name: string) => request<SavedScreen>('GET', `/${encodeURIComponent(name)}`),
  save: (name: string, spec: Spec, condition: SaveCondition) =>
    request<{ issues: SpecIssue[]; version: string }>(
      'PUT',
      `/${encodeURIComponent(name)}`,
      spec,
      'version' in condition ? { 'if-match': condition.version } : { 'if-none-match': '*' },
    ),
};

export type ApiResult<T> =
  | { ok: true; value: T }
  | { ok: false; message: string; code?: StoreError['code'] };

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Promise<ApiResult<T>> {
  let response: Response;
  try {
    response = await fetch(`/api/screens${path}`, {
      method,
      ...(body === undefined
        ? {}
        : {
            headers: { 'content-type': 'application/json', ...headers },
            body: JSON.stringify(body),
          }),
    });
  } catch {
    return { ok: false, message: 'The builder dev server is not reachable.' };
  }
  const json = (await response.json()) as T | Partial<StoreError>;
  if (response.ok) {
    return { ok: true, value: json as T };
  }
  const { message, code } = json as Partial<StoreError>;
  return { ok: false, message: message ?? `Error ${response.status}`, ...(code && { code }) };
}
