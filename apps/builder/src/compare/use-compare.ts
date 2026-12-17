import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { COMPARE_WIDTHS, type CompareRequest, type CompareWidth } from '../compare-api.ts';
import { unwrap } from '../screens-queries.ts';
import { requestCompare } from './compare-client.ts';

/** The widest page width, the default of the panel. */
export const DEFAULT_COMPARE_WIDTH: CompareWidth = 1280;

/** Where the last URL compared for a screen is kept: a view setting of this browser. */
export const compareUrlKey = (name: string) => `screen-builder:compare-url:${name}`;

function browserStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

/** The URL last compared for this screen, or ''. */
export function readCompareUrl(name: string): string {
  try {
    return browserStorage()?.getItem(compareUrlKey(name)) ?? '';
  } catch {
    return '';
  }
}

function writeCompareUrl(name: string, url: string): void {
  try {
    browserStorage()?.setItem(compareUrlKey(name), url);
  } catch {
    // Storage is full or blocked: the URL only lasts for this session.
  }
}

/** The widths as the choices the width select offers. */
export const WIDTH_CHOICES = COMPARE_WIDTHS.map((width) => ({
  value: String(width),
  label: `${width} px`,
}));

/**
 * The state of the Compare panel for one screen: the URL (remembered per screen) and the width, and the
 * comparison request. Give the panel a `key` of the screen name so another screen starts fresh.
 */
export function useCompare(name: string) {
  const [url, setUrl] = useState(() => readCompareUrl(name));
  const [width, setWidth] = useState<CompareWidth>(DEFAULT_COMPARE_WIDTH);
  const mutation = useMutation({
    mutationFn: async (request: CompareRequest) => unwrap(await requestCompare(name, request)),
  });

  function run() {
    const trimmed = url.trim();
    if (trimmed === '') return;
    writeCompareUrl(name, trimmed);
    mutation.mutate({ url: trimmed, width });
  }

  return { url, setUrl, width, setWidth, run, mutation };
}
