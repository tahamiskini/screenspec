import { createPreviewSource, type PreviewSource } from './preview-source.ts';

/** The name of the global a picture-taking browser sets before the page loads (ADR 35). */
export const CAPTURE_GLOBAL = '__SCREEN_BUILDER_CAPTURE__';

/**
 * The preview's source in capture mode: when the page was opened by `packages/screenshot`, which hands the
 * screen over in {@link CAPTURE_GLOBAL}, the screen goes straight into a source and no host is contacted.
 * Returns undefined for the MCP App path.
 */
export function captureSource(target: object): PreviewSource | undefined {
  if (!(CAPTURE_GLOBAL in target)) return undefined;
  const source = createPreviewSource();
  source.setResult({ structuredContent: (target as Record<string, unknown>)[CAPTURE_GLOBAL] });
  return source;
}

/** Tells the picture-taking browser the screen is drawn. */
export function markCaptureReady(root: HTMLElement): void {
  root.dataset.captureReady = 'true';
}

/** Tells the picture-taking browser why the screen can't be drawn. */
export function markCaptureError(root: HTMLElement, message: string): void {
  root.dataset.captureError = message;
}
