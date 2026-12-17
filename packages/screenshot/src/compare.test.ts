import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { compareImages } from './compare.ts';

const fixture = (name: string) =>
  new Uint8Array(readFileSync(path.join(import.meta.dirname, '../fixtures', name)));

describe('compareImages', () => {
  it('passes identical pictures with no regions', () => {
    const result = compareImages(fixture('base.png'), fixture('base.png'));
    expect(result).toMatchObject({ differentPixels: 0, share: 0, pass: true, regions: [] });
    expect(result.designSize).toEqual({ width: 120, height: 80 });
  });

  it('finds the box of a changed block', () => {
    const result = compareImages(fixture('base.png'), fixture('block.png'));
    expect(result.differentPixels).toBe(30 * 20);
    expect(result.regions).toEqual([{ x: 70, y: 40, width: 30, height: 20, pixels: 600 }]);
    // The content box holds the bar and the block: x 10 to 99, y 10 to 59
    expect(result.contentArea).toBe(90 * 50);
    expect(result.share).toBeCloseTo(600 / 4500);
    expect(result.pass).toBe(false);
  });

  it('passes a change below the threshold and fails it above', () => {
    const base = fixture('base.png');
    const block = fixture('block.png');
    expect(compareImages(base, block, { threshold: 0.14 }).pass).toBe(true);
    expect(compareImages(base, block, { threshold: 600 / 4500 }).pass).toBe(true);
    expect(compareImages(base, block, { threshold: 0.13 }).pass).toBe(false);
  });

  it('counts a different height as a difference, not an error', () => {
    const result = compareImages(fixture('base.png'), fixture('taller.png'));
    expect(result).toMatchObject({ width: 120, height: 100, differentPixels: 120 * 20 });
    expect(result.designSize.height).toBe(80);
    expect(result.builtSize.height).toBe(100);
    expect(result.regions).toEqual([{ x: 0, y: 80, width: 120, height: 20, pixels: 2400 }]);
  });

  it('measures the share against the content, not the empty page around it', () => {
    // 1280 x 800 white page, one 200 x 40 bar: a recoloured bar differs in 8000 px, 0.8% of the page
    const page = (color: readonly [number, number, number]) => {
      const png = new PNG({ width: 1280, height: 800 });
      png.data.fill(255);
      for (let y = 100; y < 140; y++) {
        for (let x = 100; x < 300; x++) {
          const i = (y * 1280 + x) * 4;
          png.data[i] = color[0];
          png.data[i + 1] = color[1];
          png.data[i + 2] = color[2];
        }
      }
      return new Uint8Array(PNG.sync.write(png));
    };
    const result = compareImages(page([30, 30, 30]), page([40, 90, 220]));
    expect(result.differentPixels).toBe(8000);
    expect(result.differentPixels / (1280 * 800)).toBeLessThan(0.01);
    // The bar is smaller than a tenth of the page, so the floor is the area
    expect(result.contentArea).toBe(Math.ceil(1280 * 800 * 0.1));
    expect(result.share).toBeCloseTo(8000 / 102_400);
    expect(result.pass).toBe(false);
  });

  it('does not let a flat picture divide by zero', () => {
    const flat = new PNG({ width: 20, height: 20 });
    flat.data.fill(255);
    const bytes = new Uint8Array(PNG.sync.write(flat));
    expect(compareImages(bytes, bytes)).toMatchObject({ share: 0, contentArea: 40, pass: true });
  });

  it('ignores anti-aliased edge pixels', () => {
    const result = compareImages(fixture('wedge-hard.png'), fixture('wedge-soft.png'));
    expect(result.differentPixels).toBe(0);
    expect(result.pass).toBe(true);
  });

  it('writes a diff and a side-by-side picture with the region outlined', () => {
    const result = compareImages(fixture('base.png'), fixture('block.png'));
    const diff = PNG.sync.read(Buffer.from(result.diff));
    const sideBySide = PNG.sync.read(Buffer.from(result.sideBySide));
    expect(diff.width).toBe(120);
    expect(sideBySide.width).toBe(120 * 2 + 16);
    expect(sideBySide.height).toBe(80);

    // The outline starts 2px outside the box: pixel (68, 40) is red on both sides of the side-by-side
    const pixel = (image: PNG, x: number, y: number) => [
      ...image.data.subarray((y * image.width + x) * 4, (y * image.width + x) * 4 + 3),
    ];
    expect(pixel(sideBySide, 68, 50)).toEqual([255, 0, 0]);
    expect(pixel(sideBySide, 136 + 68, 50)).toEqual([255, 0, 0]);
    expect(pixel(sideBySide, 10, 10)).not.toEqual([255, 0, 0]);
  });
});
