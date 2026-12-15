import type { Spec } from '@screen-builder/spec';
import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ApiResult, api, type SaveCondition } from './api.ts';

/** A query client for the builder; the dev API is local, so failures are not retried. */
export function createQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

/** Query keys for saved screens. */
export const screenKeys = {
  list: ['screens'] as const,
  one: (name: string) => ['screens', name] as const,
};

/** A failed API call, with the store's error code when the server sent one. */
export class ApiError extends Error {
  readonly code: string | undefined;

  constructor(message: string, code?: string) {
    super(message);
    this.code = code;
  }
}

/** Unwraps an API result, throwing its message so queries and mutations see a failure. */
export function unwrap<T>(result: ApiResult<T>): T {
  if (!result.ok) {
    throw new ApiError(result.message, result.code);
  }
  return result.value;
}

const listOptions = () => ({
  queryKey: screenKeys.list,
  queryFn: async () => unwrap(await api.list()),
});

const screenOptions = (name: string) => ({
  queryKey: screenKeys.one(name),
  queryFn: async () => unwrap(await api.load(name)),
});

/** The saved screens, newest data from the dev API. */
export function useScreenList() {
  return useQuery(listOptions());
}

/**
 * One saved screen by name, refetched when the window regains focus so a change made elsewhere (an agent
 * over MCP) shows up. Does nothing while `name` is undefined.
 */
export function useScreen(name: string | undefined) {
  return useQuery({ ...screenOptions(name ?? ''), enabled: name !== undefined });
}

/**
 * Saves a screen if the file still matches `condition`, then refreshes the list and that screen's cached
 * copy. A refused save fails with an {@link ApiError} whose code is "conflict".
 */
export function useSaveScreen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      name,
      spec,
      condition,
    }: {
      name: string;
      spec: Spec;
      condition: SaveCondition;
    }) => unwrap(await api.save(name, spec, condition)),
    onSuccess: (_result, { name }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: screenKeys.list, exact: true }),
        queryClient.invalidateQueries({ queryKey: screenKeys.one(name) }),
      ]),
  });
}

/** Fetches a screen fresh, ignoring cached data; for the Open action. */
export function loadScreen(queryClient: QueryClient, name: string) {
  return queryClient.fetchQuery({ ...screenOptions(name), staleTime: 0 });
}
