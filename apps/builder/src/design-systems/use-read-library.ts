import type { Dispatch } from 'react';
import { useCloneGit, useInspectLibrary, useLinkLibrary } from '../design-systems-queries.ts';
import { ApiError } from '../screens-queries.ts';
import type { WizardAction } from './use-wizard.ts';

/**
 * Reads the library folder: `link` (what package it is), then `inspect` (its exports). A git repository is
 * cloned at the chosen tag first. The answer goes into the wizard's state; nothing is written to the saved design
 * systems. Returns whether the read worked, so Next knows to go on.
 */
export function useReadLibrary(dispatch: Dispatch<WizardAction>) {
  const link = useLinkLibrary();
  const clone = useCloneGit();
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

  const failure = link.error ?? clone.error ?? inspect.error;
  return {
    read,
    readGit,
    pending: link.isPending || clone.isPending || inspect.isPending,
    error: failure?.message,
    /** The API's error code of the failed read, e.g. `git_refused`. */
    errorCode: failure instanceof ApiError ? failure.code : undefined,
  };
}
