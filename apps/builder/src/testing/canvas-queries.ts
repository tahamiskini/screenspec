import { type BoundFunctions, type queries, within } from '@testing-library/react';

/** The canvas frame's iframe. Throws if the editor is not rendered or the frame is not ready. */
export function canvasFrame(): HTMLIFrameElement {
  const frame = document.querySelector<HTMLIFrameElement>('iframe.canvas-frame');
  if (!frame?.contentDocument?.body.firstElementChild) {
    throw new Error('The canvas frame is not rendered yet.');
  }
  return frame;
}

/** The page inside the canvas frame, where the canvas and its dropdowns are. */
export function canvasDocument(): Document {
  return canvasFrame().contentDocument as Document;
}

/** Testing Library queries for the canvas: `within` the frame's body, since `screen` only sees the page. */
export function canvasQueries(): BoundFunctions<typeof queries> {
  return within(canvasDocument().body);
}
