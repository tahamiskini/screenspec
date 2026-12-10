import type { ComponentDef, PropDef } from '@screen-builder/catalog';
import ts from 'typescript';
import { readDocs } from './jsdoc.ts';
import type { LoadedProgram, PropsEntry } from './program.ts';
import { toTypeNode } from './to-type-node.ts';

/**
 * Reads every prop of one component, own and inherited, with nothing dropped. Renderable props stay
 * props of kind `node`; normalization turns them into slots, and curation decides what to keep.
 */
export function extractComponent(loaded: LoadedProgram, entry: PropsEntry): ComponentDef {
  const { checker } = loaded;
  const propsType = loaded.propsTypes.get(entry.component);
  if (!propsType) {
    throw new Error(`${entry.component} was not loaded`);
  }

  const props: Record<string, PropDef> = {};
  for (const symbol of checker.getPropertiesOfType(propsType)) {
    const declaredIn = ownerOf(symbol);
    props[symbol.name] = {
      type: toTypeNode(checker.getTypeOfSymbol(symbol), checker),
      required: (symbol.flags & ts.SymbolFlags.Optional) === 0,
      ...readDocs(symbol, checker),
      origin: { declaredIn, inherited: declaredIn !== entry.propsType },
    };
  }

  return {
    name: entry.component,
    props: sortKeys(props),
    slots: {},
    examples: [],
    origin: { file: declarationFile(propsType), symbol: entry.symbol },
  };
}

/** The interface or type alias a property is declared in. */
function ownerOf(symbol: ts.Symbol): string {
  const declaration = symbol.declarations?.[0];
  if (!declaration) {
    return '(synthetic)';
  }
  let node: ts.Node = declaration.parent;
  if (ts.isTypeLiteralNode(node)) {
    node = node.parent;
  }
  return (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) && node.name
    ? node.name.text
    : '(anonymous)';
}

/** The declaring file, relative to its package: "@mantine/core/lib/components/Button/Button.d.mts". */
function declarationFile(type: ts.Type): string {
  const symbol = type.aliasSymbol ?? type.getSymbol();
  const fileName = symbol?.declarations?.[0]?.getSourceFile().fileName ?? '(unknown)';
  const marker = 'node_modules/';
  const index = fileName.lastIndexOf(marker);
  return index === -1
    ? (fileName.split('/').slice(-1)[0] ?? fileName)
    : fileName.slice(index + marker.length);
}

function sortKeys<T>(record: Record<string, T>): Record<string, T> {
  return Object.fromEntries(Object.entries(record).sort(([a], [b]) => a.localeCompare(b)));
}
