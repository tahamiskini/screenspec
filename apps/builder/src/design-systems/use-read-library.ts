import type { Dispatch } from 'react';
import {
  DesignSystemsApiError,
  useCloneGit,
  useInspectLibrary,
  useInstallNpm,
  useLinkLibrary,
} from '../design-systems-queries.ts';
import { ApiError } from '../screens-queries.ts';
import type { WizardAction } from './use-wizard.ts';

/**
 * Reads the library folder: `link` (what package it is), then `inspect` (its exports). A git repository is
 * cloned at the chosen tag first; an npm package is installed at the chosen version first. The answer goes into the wizard's state; nothing is written to the saved design
 * systems. Returns whether the read worked, so Next knows to go on.
 */
export function useReadLibrary(dispatch: Dispatch<WizardAction>) {
  const link = useLinkLibrary();
  const clone = useCloneGit();
  const install = useInstallNpm();
  const inspect = useInspectLibrary();

  async function read(name: string, path: string): Promise<boolean> {
    try {
      const linked = await link.mutateAsync({ name, path });
      const inspection = await inspect.mutateAsync({ name, path });
      dispatch({ type: 'found', found: { link: linked, inspection, name, path } });
      return true;
    } catch {
      // The failure is on the mutations, which the step shows.
      return false;
    }
  }

  /** The git form of the same read: clone the tag (the library is then a folder), then inspect it. */
  async function readGit(name: string, url: string, tag: string): Promise<boolean> {
    try {
      const cloned = await clone.mutateAsync({ name, url, tag });
      const inspection = await inspect.mutateAsync({ name, path: cloned.folder });
      dispatch({ type: 'found', found: { link: cloned, inspection, name, path: cloned.folder } });
      return true;
    } catch {
      return false;
    }
  }

  /** The npm form: install the exact version into a draft folder (the library is then a folder), then inspect it. */
  async function readNpm(
    name: string,
    packageName: string,
    version: string,
    alsoInstall: readonly string[] = [],
  ): Promise<boolean> {
    try {
      const installed = await install.mutateAsync({
        name,
        package: packageName,
        version,
        ...(alsoInstall.length > 0 ? { alsoInstall } : {}),
      });
      const inspection = await inspect.mutateAsync({ name, path: installed.folder });
      dispatch({
        type: 'found',
        found: { link: installed, inspection, name, path: installed.folder },
      });
      return true;
    } catch {
      return false;
    }
  }

  const failure = link.error ?? clone.error ?? install.error ?? inspect.error;
  return {
    read,
    readGit,
    readNpm,
    pending: link.isPending || clone.isPending || install.isPending || inspect.isPending,
    error: failure?.message,
    /** What pnpm printed when the install failed, scrubbed. */
    installLines:
      install.error instanceof DesignSystemsApiError ? install.error.install?.lines : undefined,
    /** The API's error code of the failed read, e.g. `git_refused`. */
    errorCode: failure instanceof ApiError ? failure.code : undefined,
  };
}
