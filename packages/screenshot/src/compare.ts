import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { type Box, findRegions } from './regions.ts';

export type { Box, RegionOptions } from './regions.ts';
export { findRegions } from './regions.ts';

/** Options for {@link compareImages}. */
export interface CompareOptions {
  /** The share of the content area (0 to 1) that may differ for the pictures to pass. Default 0.01. */
  readonly threshold?: number;
  /** pixelmatch's per-pixel colour distance (0 to 1); smaller is stricter. Default 0.1. */
  readonly pixelThreshold?: number;
}

/** The size of a picture in pixels. */
export interface Size {
  readonly width: number;
  readonly height: number;
}

/** What {@link compareImages} found. */
export interface Comparison {
  /** The compared size: the larger width and the larger height of the two pictures. */
  readonly width: number;
  readonly height: number;
  readonly designSize: Size;
  readonly builtSize: Size;
  /** Pixels that differ, counting the area only one picture covers. */
  readonly differentPixels: number;
  /**
   * `differentPixels` over `contentArea`, 0 to 1. Measured against the content, not the whole picture, so a
   * small change on a mostly empty page is not diluted by the empty page.
   */
  readonly share: number;
  /**
   * What `share` is measured against: the box that holds everything drawn on either picture (and every
   * difference), but at least {@link MIN_CONTENT_SHARE} of the compared area.
   */
  readonly contentArea: number;
  /** The share that was allowed. */
  readonly threshold: number;
  /** True when `share` is at or below `threshold`. */
  readonly pass: boolean;
  /** Where the pictures differ, the largest first. */
  readonly regions: readonly Box[];
  /** A PNG: the design faded, with differing pixels in red and the regions outlined. */
  readonly diff: Uint8Array;
  /** A PNG: the design, a gap, then the built screen, with the regions outlined on both. */
  readonly sideBySide: Uint8Array;
}

/** The smallest content area, as a share of the compared picture, so a near-empty page doesn't explode `share`. */
export const MIN_CONTENT_SHARE = 0.1;

/** How far a pixel's channels may add up from the page background and still count as background. */
const BACKGROUND_TOLERANCE = 8;

const RED = [255, 0, 0] as const;
const GAP = 16;
const BACKGROUND = [226, 226, 222] as const;

/** An inclusive pixel rectangle. */
interface Extent {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * The box of everything that is not page background in a picture. The background is the colour of the top
 * left pixel. Returns undefined for a picture of one flat colour.
 */
function contentExtent(image: PNG): Extent | undefined {
  const { data, width, height } = image;
  const bg = [data[0] ?? 0, data[1] ?? 0, data[2] ?? 0, data[3] ?? 0];
  let extent: Extent | undefined;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const distance =
        Math.abs((data[i] ?? 0) - (bg[0] ?? 0)) +
        Math.abs((data[i + 1] ?? 0) - (bg[1] ?? 0)) +
        Math.abs((data[i + 2] ?? 0) - (bg[2] ?? 0)) +
        Math.abs((data[i + 3] ?? 0) - (bg[3] ?? 0));
      if (distance <= BACKGROUND_TOLERANCE) continue;
      if (!extent) extent = { left: x, top: y, right: x, bottom: y };
      else {
        extent.left = Math.min(extent.left, x);
        extent.top = Math.min(extent.top, y);
        extent.right = Math.max(extent.right, x);
        extent.bottom = Math.max(extent.bottom, y);
      }
    }
  }
  return extent;
}

/** The smallest extent that holds all of the given ones. */
function union(extents: readonly (Extent | undefined)[]): Extent | undefined {
  const found = extents.filter((extent) => extent !== undefined);
  if (found.length === 0) return undefined;
  return {
    left: Math.min(...found.map((e) => e.left)),
    top: Math.min(...found.map((e) => e.top)),
    right: Math.max(...found.map((e) => e.right)),
    bottom: Math.max(...found.map((e) => e.bottom)),
  };
}

/** Copies a picture into the top left corner of a larger transparent one. */
function pad(source: PNG, width: number, height: number): PNG {
  const padded = new PNG({ width, height });
  PNG.bitblt(source, padded, 0, 0, source.width, source.height, 0, 0);
  return padded;
}

/** Draws a rectangle outline `thickness` pixels wide, clipped to the picture. */
function outline(image: PNG, box: Box, offsetX: number, thickness = 2): void {
  const set = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= image.width || y >= image.height) return;
    const index = (y * image.width + x) * 4;
    image.data[index] = RED[0];
    image.data[index + 1] = RED[1];
    image.data[index + 2] = RED[2];
    image.data[index + 3] = 255;
  };
  const left = offsetX + box.x - thickness;
  const top = box.y - thickness;
  const right = offsetX + box.x + box.width + thickness - 1;
  const bottom = box.y + box.height + thickness - 1;
  for (let t = 0; t < thickness; t++) {
    for (let x = left; x <= right; x++) {
      set(x, top + t);
      set(x, bottom - t);
    }
    for (let y = top; y <= bottom; y++) {
      set(left + t, y);
      set(right - t, y);
    }
  }
}

/** Fills transparent pixels with a flat colour, so the padding of the smaller picture is visible. */
function flatten(image: PNG): PNG {
  const flat = new PNG({ width: image.width, height: image.height });
  for (let i = 0; i < image.data.length; i += 4) {
    const alpha = (image.data[i + 3] ?? 0) / 255;
    for (let c = 0; c < 3; c++) {
      flat.data[i + c] = Math.round(
        (image.data[i + c] ?? 0) * alpha + (BACKGROUND[c] ?? 0) * (1 - alpha),
      );
    }
    flat.data[i + 3] = 255;
  }
  return flat;
}

/**
 * Compares two PNGs. Both are padded to the larger width and height, and the area only one of them covers
 * counts as differing, so a taller page is a difference, not an error. Anti-aliased edge pixels are ignored.
 * The share is the differing pixels over the content area (see {@link Comparison.contentArea}).
 * Pure: bytes in, bytes out.
 */
export function compareImages(
  design: Uint8Array,
  built: Uint8Array,
  options: CompareOptions = {},
): Comparison {
  const threshold = options.threshold ?? 0.01;
  const pixelThreshold = options.pixelThreshold ?? 0.1;
  const a = PNG.sync.read(Buffer.from(design));
  const b = PNG.sync.read(Buffer.from(built));
  const width = Math.max(a.width, b.width);
  const height = Math.max(a.height, b.height);
  const left = pad(a, width, height);
  const right = pad(b, width, height);

  // Pixels outside either picture are skipped by pixelmatch and counted below
  const outside = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x >= a.width || y >= a.height || x >= b.width || y >= b.height) {
        outside[y * width + x] = 1;
      }
    }
  }

  const diff = new PNG({ width, height });
  pixelmatch(left.data, right.data, diff.data, width, height, {
    threshold: pixelThreshold,
    includeAA: false,
    diffColor: [...RED],
    ignoreMask: outside,
  });

  const mask = new Uint8Array(width * height);
  let differentPixels = 0;
  for (let i = 0; i < mask.length; i++) {
    const index = i * 4;
    if (outside[i]) {
      mask[i] = 1;
      diff.data[index] = RED[0];
      diff.data[index + 1] = RED[1];
      diff.data[index + 2] = RED[2];
      diff.data[index + 3] = 255;
    } else if (
      diff.data[index] === RED[0] &&
      diff.data[index + 1] === RED[1] &&
      diff.data[index + 2] === RED[2]
    ) {
      mask[i] = 1;
    }
    differentPixels += mask[i] ?? 0;
  }

  const regions = findRegions(mask, width, height);
  for (const box of regions) outline(diff, box, 0);

  const sideBySide = new PNG({ width: width * 2 + GAP, height });
  const flatLeft = flatten(left);
  const flatRight = flatten(right);
  for (let i = 0; i < sideBySide.data.length; i += 4) {
    sideBySide.data[i] = BACKGROUND[0];
    sideBySide.data[i + 1] = BACKGROUND[1];
    sideBySide.data[i + 2] = BACKGROUND[2];
    sideBySide.data[i + 3] = 255;
  }
  PNG.bitblt(flatLeft, sideBySide, 0, 0, width, height, 0, 0);
  PNG.bitblt(flatRight, sideBySide, 0, 0, width, height, width + GAP, 0);
  for (const box of regions) {
    outline(sideBySide, box, 0);
    outline(sideBySide, box, width + GAP);
  }

  const drawn = union([
    contentExtent(a),
    contentExtent(b),
    ...regions.map((box) => ({
      left: box.x,
      top: box.y,
      right: box.x + box.width - 1,
      bottom: box.y + box.height - 1,
    })),
  ]);
  const boxArea = drawn ? (drawn.right - drawn.left + 1) * (drawn.bottom - drawn.top + 1) : 0;
  const contentArea = Math.max(boxArea, Math.ceil(width * height * MIN_CONTENT_SHARE));
  const share = differentPixels / contentArea;
  return {
    width,
    height,
    designSize: { width: a.width, height: a.height },
    builtSize: { width: b.width, height: b.height },
    differentPixels,
    contentArea,
    share,
    threshold,
    pass: share <= threshold,
    regions,
    diff: PNG.sync.write(diff),
    sideBySide: PNG.sync.write(sideBySide),
  };
}
