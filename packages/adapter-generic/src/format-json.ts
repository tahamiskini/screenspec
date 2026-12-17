const WIDTH = 100;

/**
 * JSON text the way Biome formats it, so a file the wizard writes passes `pnpm lint` unchanged: two-space
 * indent, objects one member per line, and an array of plain values on one line when it fits in 100
 * columns. Key order is kept.
 */
export function formatJson(value: unknown): string {
  return `${format(value, 0, '', false)}\n`;
}

function isScalar(value: unknown): boolean {
  return value === null || typeof value !== 'object';
}

function format(value: unknown, depth: number, prefix: string, comma: boolean): string {
  const pad = '  '.repeat(depth);
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    if (value.every(isScalar)) {
      const inline = `[${value.map((item) => JSON.stringify(item)).join(', ')}]`;
      if (pad.length + prefix.length + inline.length + (comma ? 1 : 0) <= WIDTH) return inline;
    }
    const items = value.map(
      (item, index) =>
        `${pad}  ${format(item, depth + 1, '', false)}${index < value.length - 1 ? ',' : ''}`,
    );
    return `[\n${items.join('\n')}\n${pad}]`;
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value).filter(([, item]) => item !== undefined);
    if (entries.length === 0) return '{}';
    const members = entries.map(([key, item], index) => {
      const head = `${JSON.stringify(key)}: `;
      const last = index === entries.length - 1;
      return `${pad}  ${head}${format(item, depth + 1, head, !last)}${last ? '' : ','}`;
    });
    return `{\n${members.join('\n')}\n${pad}}`;
  }
  return JSON.stringify(value);
}
