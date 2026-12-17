import type { ApiResult } from '../api.ts';
import type { CompareError, CompareRequest, CompareResponse } from '../compare-api.ts';

/** Asks the dev server to compare the saved screen with the running app (`POST /api/compare/<name>`). */
export async function requestCompare(
  name: string,
  body: CompareRequest,
): Promise<ApiResult<CompareResponse>> {
  let response: Response;
  try {
    response = await fetch(`/api/compare/${encodeURIComponent(name)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    return { ok: false, message: 'The builder dev server is not reachable.' };
  }
  const json = (await response.json().catch(() => ({}))) as CompareResponse | Partial<CompareError>;
  if (response.ok) return { ok: true, value: json as CompareResponse };
  const { message } = json as Partial<CompareError>;
  return { ok: false, message: message ?? `Error ${response.status}` };
}
