import type { Spec } from '@screen-builder/spec';
import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ApiResult, api } from './api.ts';

/** A query client for the builder; the dev API is local, so failures are not retried. */
export function createQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

/** Query keys for saved screens. */
export const screenKeys = {
  list: ['screens'] as const,
  one: (name: string) => ['screens', name] as const,
};

/** Unwraps an API result, throwing its message so queries and mutations see a failure. */
export function unwrap<T>(result: ApiResult<T>): T {
  if (!result.ok) {
    throw new Error(result.message);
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

/** One saved screen by name. */
export function useScreen(name: string) {
  return useQuery(screenOptions(name));
}

/** Saves a screen, then refreshes the list and that screen's cached copy. */
export function useSaveScreen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ name, spec }: { name: string; spec: Spec }) =>
      unwrap(await api.save(name, spec)),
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
