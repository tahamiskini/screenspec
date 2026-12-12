import { describe, expect, it } from 'vitest';
import {
  edgeScrollSpeed,
  type FrameBox,
  frameBox,
  ghostTranslation,
  pointToPage,
  rectToPage,
} from './frame-geometry.ts';

const plain: FrameBox = { left: 300, top: 56, scale: 1 };
const half: FrameBox = { left: 300, top: 56, scale: 0.5 };

describe('frameBox', () => {
  it.each([
    { name: 'not scaled', rect: { left: 10, top: 20, width: 768 }, layout: 768, scale: 1 },
    { name: 'scaled to half', rect: { left: 10, top: 20, width: 640 }, layout: 1280, scale: 0.5 },
    { name: 'no layout yet', rect: { left: 10, top: 20, width: 0 }, layout: 0, scale: 1 },
  ])('$name', ({ rect, layout, scale }) => {
    expect(frameBox(rect, layout)).toEqual({ left: 10, top: 20, scale });
  });
});

describe('pointToPage', () => {
  it.each([
    {
      name: 'adds the frame offset',
      frame: plain,
      point: { x: 10, y: 20 },
      page: { x: 310, y: 76 },
    },
    {
      name: 'scales before adding',
      frame: half,
      point: { x: 100, y: 200 },
      page: { x: 350, y: 156 },
    },
    { name: 'the frame origin', frame: half, point: { x: 0, y: 0 }, page: { x: 300, y: 56 } },
    { name: 'outside the frame', frame: plain, point: { x: -5, y: -6 }, page: { x: 295, y: 50 } },
  ])('$name', ({ frame, point, page }) => {
    expect(pointToPage(point, frame)).toEqual(page);
  });
});

describe('rectToPage', () => {
  it.each([
    {
      name: 'moves a box',
      frame: plain,
      rect: { left: 10, top: 20, width: 100, height: 40 },
      page: { left: 310, top: 76, width: 100, height: 40 },
    },
    {
      name: 'moves and shrinks a box',
      frame: half,
      rect: { left: 100, top: 200, width: 100, height: 40 },
      page: { left: 350, top: 156, width: 50, height: 20 },
    },
  ])('$name', ({ frame, rect, page }) => {
    expect(rectToPage(rect, frame)).toEqual(page);
  });
});

describe('ghostTranslation', () => {
  it.each([
    {
      name: 'not moved yet, not scaled',
      frame: plain,
      delta: { x: 0, y: 0 },
      from: { x: 40, y: 80 },
    },
    { name: 'moved, not scaled', frame: plain, delta: { x: 15, y: -10 }, from: { x: 40, y: 80 } },
    { name: 'moved, scaled', frame: half, delta: { x: 30, y: 20 }, from: { x: 40, y: 80 } },
  ])('$name: puts the ghost where its corner converts to', ({ frame, delta, from }) => {
    const shift = ghostTranslation(delta, from, frame);
    const corner = pointToPage({ x: from.x + delta.x, y: from.y + delta.y }, frame);
    expect({ x: from.x + shift.x, y: from.y + shift.y }).toEqual(corner);
  });
});

describe('edgeScrollSpeed', () => {
  it.each([
    { name: 'in the middle', at: 300, speed: 0 },
    { name: 'just outside the zone at the top', at: 164, speed: 0 },
    { name: 'on the top edge of the zone', at: 100, speed: -20 },
    { name: 'halfway into the top zone', at: 132, speed: -10 },
    { name: 'beyond the top edge', at: 40, speed: -20 },
    { name: 'halfway into the bottom zone', at: 468, speed: 10 },
    { name: 'on the bottom edge', at: 500, speed: 20 },
  ])('$name', ({ at, speed }) => {
    expect(edgeScrollSpeed(at, 100, 500, 64, 20)).toBe(speed);
  });
});
