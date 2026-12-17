// Writes the fixture PNGs the comparison tests read: `node packages/screenshot/fixtures/generate.ts`.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';

type Paint = (x: number, y: number) => readonly [number, number, number];

function picture(width: number, height: number, paint: Paint): Buffer {
  const png = new PNG({ width, height });
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b] = paint(x, y);
      const i = (y * width + x) * 4;
      png.data[i] = r;
      png.data[i + 1] = g;
      png.data[i + 2] = b;
      png.data[i + 3] = 255;
    }
  }
  return PNG.sync.write(png);
}

const WHITE = [255, 255, 255] as const;
const DARK = [30, 30, 30] as const;
const BLUE = [40, 90, 220] as const;

const inside = (x: number, y: number, left: number, top: number, w: number, h: number) =>
  x >= left && x < left + w && y >= top && y < top + h;

/** 120 x 80: white page with a dark bar. */
const base: Paint = (x, y) => (inside(x, y, 10, 10, 40, 20) ? DARK : WHITE);

/** A black wedge below the line y = x / 2: a hard edge, and the same edge anti-aliased. */
const wedge =
  (soft: boolean): Paint =>
  (x, y) => {
    const edge = x / 2;
    if (y > edge + 1) return DARK;
    if (soft && y > edge) return [142, 142, 142];
    return WHITE;
  };

const out = (name: string, data: Buffer) =>
  writeFileSync(path.join(import.meta.dirname, name), data);

out('base.png', picture(120, 80, base));
out(
  'block.png',
  picture(120, 80, (x, y) => (inside(x, y, 70, 40, 30, 20) ? BLUE : base(x, y))),
);
out('taller.png', picture(120, 100, base));
out('wedge-hard.png', picture(120, 80, wedge(false)));
out('wedge-soft.png', picture(120, 80, wedge(true)));
