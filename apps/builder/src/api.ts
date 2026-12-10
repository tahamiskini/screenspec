import type { SavedScreen, ScreenSummary, StoreError } from '@screen-builder/screens-store/browser';
import type { Spec, SpecIssue } from '@screen-builder/spec';

/** The browser side of the dev API in `dev-api.ts`. */
export const api = {
  list: () => request<ScreenSummary[]>('GET', ''),
  load: (name: string) => request<SavedScreen>('GET', `/${encodeURIComponent(name)}`),
  save: (name: string, spec: Spec) =>
    request<{ issues: SpecIssue[] }>('PUT', `/${encodeURIComponent(name)}`, spec),
};

export type ApiResult<T> = { ok: true; value: T } | { ok: false; message: string };

async function request<T>(method: string, path: string, body?: unknown): Promise<ApiResult<T>> {
  let response: Response;
  try {
    response = await fetch(`/api/screens${path}`, {
      method,
      ...(body === undefined
        ? {}
        : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    });
  } catch {
    return { ok: false, message: 'The builder dev server is not reachable.' };
  }
  const json = (await response.json()) as T | Partial<StoreError>;
  return response.ok
    ? { ok: true, value: json as T }
    : { ok: false, message: (json as Partial<StoreError>).message ?? `Error ${response.status}` };
}
