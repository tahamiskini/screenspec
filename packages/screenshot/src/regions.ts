/** A rectangle of differing pixels. */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** How many pixels in the box differ. */
  readonly pixels: number;
}

/** Options for {@link findRegions}. */
export interface RegionOptions {
  /** Side of a grid cell in pixels. Default 8. */
  readonly cell?: number;
  /** Differing cells at most this many cells apart (in either direction) join one region. Default 2. */
  readonly gap?: number;
  /** The most regions returned. The smallest beyond it are merged into one last box. Default 20. */
  readonly max?: number;
}

const DEFAULTS = { cell: 8, gap: 2, max: 20 } as const;

/**
 * Groups the differing pixels of a mask (one byte per pixel, non-zero for a difference) into boxes, largest
 * first by differing pixels. Pixels are bucketed into grid cells, cells within `gap` cells of each other are
 * joined (connected components), and each component's box is the exact extent of its pixels. When there are
 * more than `max` components, the smallest ones are merged into a single box that covers them all, so no
 * differing pixel goes unreported.
 */
export function findRegions(
  mask: Uint8Array,
  width: number,
  height: number,
  options: RegionOptions = {},
): Box[] {
  const { cell, gap, max } = { ...DEFAULTS, ...options };
  const columns = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  const on = new Uint8Array(columns * rows);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x]) on[Math.floor(y / cell) * columns + Math.floor(x / cell)] = 1;
    }
  }

  const label = new Int32Array(columns * rows).fill(-1);
  let count = 0;
  for (let start = 0; start < on.length; start++) {
    if (!on[start] || label[start] !== -1) continue;
    const stack = [start];
    label[start] = count;
    while (stack.length > 0) {
      const current = stack.pop() ?? 0;
      const cx = current % columns;
      const cy = Math.floor(current / columns);
      for (let ny = Math.max(0, cy - gap - 1); ny <= Math.min(rows - 1, cy + gap + 1); ny++) {
        for (let nx = Math.max(0, cx - gap - 1); nx <= Math.min(columns - 1, cx + gap + 1); nx++) {
          const index = ny * columns + nx;
          if (on[index] && label[index] === -1) {
            label[index] = count;
            stack.push(index);
          }
        }
      }
    }
    count++;
  }

  const found = Array.from({ length: count }, () => ({
    left: Number.POSITIVE_INFINITY,
    top: Number.POSITIVE_INFINITY,
    right: -1,
    bottom: -1,
    pixels: 0,
  }));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!mask[y * width + x]) continue;
      const component = found[label[Math.floor(y / cell) * columns + Math.floor(x / cell)] ?? 0];
      if (!component) continue;
      component.left = Math.min(component.left, x);
      component.top = Math.min(component.top, y);
      component.right = Math.max(component.right, x);
      component.bottom = Math.max(component.bottom, y);
      component.pixels++;
    }
  }

  const sorted = found.sort((a, b) => b.pixels - a.pixels);
  const kept = sorted.slice(0, max);
  const rest = sorted.slice(max);
  if (rest.length > 0) {
    kept.pop();
    const merged = [...rest, sorted[max - 1]].filter((box) => box !== undefined);
    kept.push({
      left: Math.min(...merged.map((box) => box.left)),
      top: Math.min(...merged.map((box) => box.top)),
      right: Math.max(...merged.map((box) => box.right)),
      bottom: Math.max(...merged.map((box) => box.bottom)),
      pixels: merged.reduce((sum, box) => sum + box.pixels, 0),
    });
  }
  return kept.map(({ left, top, right, bottom, pixels }) => ({
    x: left,
    y: top,
    width: right - left + 1,
    height: bottom - top + 1,
    pixels,
  }));
}
