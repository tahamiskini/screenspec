import type { PropDefault } from '@screen-builder/catalog';
import ts from 'typescript';

export interface PropDocs {
  readonly description?: string;
  readonly default?: PropDefault;
}

/** Reads a symbol's JSDoc description and `@default`, inline or as a tag. */
export function readDocs(symbol: ts.Symbol, checker: ts.TypeChecker): PropDocs {
  let text = ts.displayPartsToString(symbol.getDocumentationComment(checker)).trim();
  let expression: string | undefined;

  const tag = symbol.getJsDocTags(checker).find((candidate) => candidate.name === 'default');
  if (tag) {
    expression = ts.displayPartsToString(tag.text).trim();
  }
  const inline = text.match(/\s*@default\s+(.+)$/s);
  if (inline?.[1]) {
    expression ??= inline[1].trim();
    text = text.slice(0, inline.index).trim();
  }

  return {
    ...(text ? { description: text } : {}),
    ...(expression === undefined ? {} : { default: parseDefault(expression) }),
  };
}

/** `'sm'`, `true`, `12` become values; anything else (`theme.primaryColor`) stays an expression. */
export function parseDefault(expression: string): PropDefault {
  const quoted = expression.match(/^(['"`])(.*)\1$/);
  if (quoted) {
    return { value: quoted[2] ?? '' };
  }
  if (expression === 'true' || expression === 'false') {
    return { value: expression === 'true' };
  }
  if (expression === 'null') {
    return { value: null };
  }
  if (/^-?\d+(\.\d+)?$/.test(expression)) {
    return { value: Number(expression) };
  }
  return { expression };
}
