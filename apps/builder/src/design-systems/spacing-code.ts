import { stackEmitter } from '@screen-builder/adapter-generic/map';
import type { SpacingFile } from '@screen-builder/catalog';

/**
 * The TSX the TSX export writes for a stack of two sample children in this spacing, using the same
 * `stackEmitter` the export runs. `flex` has no emitter: the export writes its default `div`.
 */
export function spacingCode(
  spacing: SpacingFile,
  packageName: string,
  direction: 'row' | 'column',
  child: string,
): string {
  const emitter = stackEmitter(spacing, packageName);
  const children = [`  <${child}>Save</${child}>`, `  <${child}>Cancel</${child}>`].join('\n');
  if (!emitter) {
    return `<div style={{ display: 'flex', flexDirection: '${direction}', gap: 12 }}>\n${children}\n</div>`;
  }
  const { tag, attributes } = emitter({
    direction,
    gap: 12,
    align: 'stretch',
    wrap: false,
    justify: 'start',
    grow: false,
  });
  return `<${[tag, ...attributes].join(' ')}>\n${children}\n</${tag}>`;
}
