import { expect, it } from 'vitest';
import { frameContentHeight } from './frame-height.ts';

/** A frame whose content takes `content` of the window height, plus 24px of padding. */
const frameWith = (content: (viewport: number) => number) => {
  const frame = { style: { height: '48px' } } as HTMLIFrameElement;
  return {
    frame,
    measure: () => content(Number.parseFloat(frame.style.height)) + 24,
  };
};

it.each<[string, (viewport: number) => number, number]>([
  ['content with its own height', () => 900, 924],
  ['content as tall as its window', (viewport) => viewport, 504],
])('settles at once for %s', (_label, content, expected) => {
  const { frame, measure } = frameWith(content);
  for (let round = 0; round < 3; round += 1) {
    const height = frameContentHeight(frame, measure);
    expect(height).toBe(expected);
    frame.style.height = `${height}px`;
  }
});

it("puts the frame's own height back", () => {
  const { frame, measure } = frameWith(() => 10);
  frameContentHeight(frame, measure);
  expect(frame.style.height).toBe('48px');
});
