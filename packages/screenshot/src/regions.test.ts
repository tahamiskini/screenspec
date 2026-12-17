import { describe, expect, it } from 'vitest';
import { findRegions } from './regions.ts';

/** A mask from rectangles `[x, y, width, height]`. */
function mask(
  width: number,
  height: number,
  rects: readonly (readonly [number, number, number, number])[],
) {
  const data = new Uint8Array(width * height);
  for (const [rx, ry, rw, rh] of rects) {
    for (let y = ry; y < ry + rh; y++) for (let x = rx; x < rx + rw; x++) data[y * width + x] = 1;
  }
  return data;
}

describe('findRegions', () => {
  it.each([
    ['nothing differs', [], []],
    ['one block', [[10, 20, 30, 15]], [{ x: 10, y: 20, width: 30, height: 15, pixels: 450 }]],
    [
      'two far apart blocks, the larger first',
      [
        [5, 5, 10, 10],
        [100, 80, 20, 20],
      ],
      [
        { x: 100, y: 80, width: 20, height: 20, pixels: 400 },
        { x: 5, y: 5, width: 10, height: 10, pixels: 100 },
      ],
    ],
    [
      'two close blocks join into one box',
      [
        [10, 10, 10, 10],
        [26, 10, 10, 10],
      ],
      [{ x: 10, y: 10, width: 26, height: 10, pixels: 200 }],
    ],
    ['a single pixel', [[3, 4, 1, 1]], [{ x: 3, y: 4, width: 1, height: 1, pixels: 1 }]],
  ] as const)('%s', (_case, rects, expected) => {
    expect(findRegions(mask(160, 120, rects), 160, 120)).toEqual(expected);
  });

  it('merges the smallest regions beyond the cap into one box', () => {
    // Five blocks of different sizes, far apart, with a cap of 3
    const rects = [
      [0, 0, 10, 10],
      [50, 0, 9, 9],
      [100, 0, 8, 8],
      [0, 60, 4, 4],
      [100, 60, 2, 2],
    ] as const;
    const regions = findRegions(mask(120, 80, rects), 120, 80, { max: 3 });
    expect(regions).toHaveLength(3);
    expect(regions[0]).toMatchObject({ x: 0, y: 0, pixels: 100 });
    expect(regions[1]).toMatchObject({ x: 50, y: 0, pixels: 81 });
    // 8x8 + 4x4 + 2x2 pixels, covering all three
    expect(regions[2]).toEqual({ x: 0, y: 0, width: 108, height: 64, pixels: 84 });
  });
});
