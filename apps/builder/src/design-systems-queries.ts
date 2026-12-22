import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CheckRequest,
  CheckResponse,
  DesignSystemDetail,
  DesignSystemSummary,
  DesignSystemsError,
  DiffRequest,
  DiffResponse,
  DraftRequest,
  DraftResponse,
  GitCloneRequest,
  GitCloneResponse,
  GitTagsRequest,
  GitTagsResponse,
  InspectRequest,
  InspectResponse,
  InstallOutput,
  LinkRequest,
  LinkResponse,
  NpmCancelRequest,
  NpmCancelResponse,
  NpmInstallRequest,
  NpmInstallResponse,
  NpmVersionsRequest,
  NpmVersionsResponse,
  SaveRequest,
  SaveResponse,
  StartFrameResponse,
} from './design-systems-api.ts';
import { ApiError } from './screens-queries.ts';

/** Query keys for design systems. */
export const designSystemKeys = {
  list: ['design-systems'] as const,
  one: (name: string) => ['design-systems', name] as const,
};

/** A failed design-systems call. A failed install carries what `pnpm install` printed. */
export class DesignSystemsApiError extends ApiError {
  readonly install: InstallOutput | undefined;

  constructor(message: string, code?: string, install?: InstallOutput) {
    super(message, code);
    this.install = install;
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/design-systems${path}`, {
      method,
      // Every write needs the JSON content type (the dev API's write guard); a POST without data sends {}.
      ...(method === 'GET'
        ? {}
        : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) }),
    });
  } catch {
    throw new DesignSystemsApiError('The builder dev server is not reachable.');
  }
  const json = (await response.json()) as
    | T
    | (Partial<DesignSystemsError> & { install?: InstallOutput });
  if (response.ok) return json as T;
  const { message, code, install } = json as Partial<DesignSystemsError> & {
    install?: InstallOutput;
  };
  throw new DesignSystemsApiError(message ?? `Error ${response.status}`, code, install);
}

const enc = encodeURIComponent;

/** The design systems with their status. */
export function useDesignSystems() {
  return useQuery({
    queryKey: designSystemKeys.list,
    queryFn: () => request<DesignSystemSummary[]>('GET', ''),
  });
}

/** One saved (not built-in) design system: its file and status. Does nothing while `name` is undefined. */
export function useDesignSystem(name: string | undefined) {
  return useQuery({
    queryKey: designSystemKeys.one(name ?? ''),
    queryFn: () => request<DesignSystemDetail>('GET', `/${enc(name ?? '')}`),
    enabled: name !== undefined,
  });
}

/** Points at a library folder. Writes nothing. */
export function useLinkLibrary() {
  return useMutation({
    mutationFn: (body: LinkRequest) => request<LinkResponse>('POST', '/link', body),
  });
}

/** Reads a library's exports and props. Writes nothing. */
export function useInspectLibrary() {
  return useMutation({
    mutationFn: (body: InspectRequest) => request<InspectResponse>('POST', '/inspect', body),
  });
}

/** Builds the catalog the file would give, in memory. */
export function useDraft() {
  return useMutation({
    mutationFn: (body: DraftRequest) => request<DraftResponse>('POST', '/draft', body),
  });
}

/** Runs the check kit on a draft. */
export function useCheckDraft() {
  return useMutation({
    mutationFn: (body: CheckRequest) => request<CheckResponse>('POST', '/check', body),
  });
}

/** Writes the design system's folder and catalog, then refreshes the list. */
export function useSaveDesignSystem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ name, ...body }: SaveRequest & { name: string }) =>
      request<SaveResponse>('PUT', `/${enc(name)}`, body),
    onSuccess: (_result, { name }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: designSystemKeys.list, exact: true }),
        queryClient.invalidateQueries({ queryKey: designSystemKeys.one(name) }),
      ]),
  });
}

/** What extracting again would change. */
export function useDiffDesignSystem() {
  return useMutation({
    mutationFn: ({ name, ...body }: DiffRequest & { name: string }) =>
      request<DiffResponse>('POST', `/${enc(name)}/diff`, body),
  });
}

/** Lists a git repository's tags, newest first. Writes nothing. A refused or unreachable repository is an error with a `git_*` code. */
export function useGitTags() {
  return useMutation({
    mutationFn: (body: GitTagsRequest) => request<GitTagsResponse>('POST', '/git/tags', body),
  });
}

/** Clones a repository at a tag into `.screen-builder/sources/`, as `link` reads a folder. */
export function useCloneGit() {
  return useMutation({
    mutationFn: (body: GitCloneRequest) => request<GitCloneResponse>('POST', '/git/clone', body),
  });
}

/** Lists a package's versions, newest first, with the ones too new for pnpm's minimum release age flagged. Writes nothing. */
export function useNpmVersions() {
  return useMutation({
    mutationFn: (body: NpmVersionsRequest) =>
      request<NpmVersionsResponse>('POST', '/npm/versions', body),
  });
}

/** Installs a package version into a draft folder (or upgrades a saved design system in place), as `link` reads a folder. */
export function useInstallNpm() {
  return useMutation({
    mutationFn: (body: NpmInstallRequest) =>
      request<NpmInstallResponse>('POST', '/npm/install', body),
  });
}

/** Starts `design-systems/<name>/frame.tsx` from the wizard's template, in a folder that exists. */
export function useStartFrame() {
  return useMutation({
    mutationFn: ({ name, text }: { name: string; text: string }) =>
      request<StartFrameResponse>('POST', `/${encodeURIComponent(name)}/frame`, { text }),
  });
}

/** Throws an unsaved npm install away: the draft folder, or an upgrade's new version. */
export function useCancelNpm() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: NpmCancelRequest) => request<NpmCancelResponse>('POST', '/npm/cancel', body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: designSystemKeys.list }),
  });
}

/**
 * Cancels an unsaved npm install without a hook, for the cleanup when the wizard is left. Safe to call for
 * a design system that was saved: the server then does nothing. A failure is ignored; the next install under
 * the same name starts from a clean repository anyway.
 */
export async function cancelNpmDraft(name: string): Promise<void> {
  try {
    await request<NpmCancelResponse>('POST', '/npm/cancel', { name } satisfies NpmCancelRequest);
  } catch {
    // nothing to do: see above
  }
}
