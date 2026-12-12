import type { Point, Rect } from './drop-target.ts';

/**
 * Where the canvas frame sits in the builder page: its top left corner in the page's viewport, and how
 * much it is scaled down (1 when it is not). Boxes and pointer positions measured inside the frame are in
 * the frame's own pixels, so they convert with `left + x * scale`.
 */
export interface FrameBox {
  readonly left: number;
  readonly top: number;
  readonly scale: number;
}

/**
 * The frame's box from its measured position and its layout width. The layout width (`offsetWidth`)
 * ignores the scaling transform and the measured width (`getBoundingClientRect`) includes it, so their
 * ratio is the scale. A frame that has no layout (width 0) is not scaled.
 */
export function frameBox(
  rect: { readonly left: number; readonly top: number; readonly width: number },
  layoutWidth: number,
): FrameBox {
  return { left: rect.left, top: rect.top, scale: layoutWidth > 0 ? rect.width / layoutWidth : 1 };
}

/** A point measured in the frame, in the page's viewport coordinates. */
export function pointToPage(point: Point, frame: FrameBox): Point {
  return { x: frame.left + point.x * frame.scale, y: frame.top + point.y * frame.scale };
}

/** A box measured in the frame, in the page's viewport coordinates. */
export function rectToPage(rect: Rect, frame: FrameBox): Rect {
  return {
    left: frame.left + rect.left * frame.scale,
    top: frame.top + rect.top * frame.scale,
    width: rect.width * frame.scale,
    height: rect.height * frame.scale,
  };
}

/**
 * The drag ghost's translation for an item picked up inside the frame. The ghost sits on the page at the
 * item's box as the frame measured it (`from`) and is moved by `delta` frame pixels, so the shift puts its
 * top left corner where the same corner would be after converting to page coordinates.
 */
export function ghostTranslation(delta: Point, from: Point, frame: FrameBox): Point {
  return {
    x: delta.x * frame.scale + frame.left + from.x * (frame.scale - 1),
    y: delta.y * frame.scale + frame.top + from.y * (frame.scale - 1),
  };
}

/**
 * How far to scroll a container in one animation frame while the pointer is at `position` between its `start` and
 * `end` edges: 0 in the middle, up to `max` towards an edge once within `zone` pixels of it, negative
 * towards the start.
 */
export function edgeScrollSpeed(
  position: number,
  start: number,
  end: number,
  zone: number,
  max: number,
): number {
  if (position < start + zone) {
    return -max * Math.min(1, (start + zone - position) / zone);
  }
  if (position > end - zone) {
    return max * Math.min(1, (position - (end - zone)) / zone);
  }
  return 0;
}
