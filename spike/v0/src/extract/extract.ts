import ts from 'typescript';
import path from 'node:path';
import fs from 'node:fs';
import {
  CHILDREN,
  CLOSED_OPEN_UNIONS,
  COMPONENTS,
  HTML_ATTRIBUTE_ALLOWLIST,
  INHERITED_ALLOWLIST,
} from './config.js';
import { NODE_REF, SHARED_DEFS, describe, typeToSchema, type Schema, type UnmappedEntry } from './typeToSchema.js';

export const ROOT = path.resolve(import.meta.dirname, '../..');

/** Props declared by these interfaces are shared by every Mantine component and left out of v1. */
const EXCLUDED_OWNERS = new Set([
  'BoxProps',
  'BoxComponentProps',
  'MantineStyleProps',
  'StylesApiProps',
  'CompoundStylesApiProps',
]);
const DOM_PATH = /node_modules\/(@types\/react|typescript)\//;

export interface ExtractResult {
  component: string;
  schema: Schema;
  unmapped: UnmappedEntry[];
  /** Number of inherited props left out, keyed by the interface they come from. */
  excluded: Record<string, number>;
  included: string[];
}

export function mantineVersion(): string {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'node_modules/@mantine/core/package.json'), 'utf8'));
  return pkg.version as string;
}

export function createExtractor() {
  const configPath = path.join(ROOT, 'tsconfig.json');
  const parsed = ts.getParsedCommandLineOfConfigFile(configPath, {}, {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: (d) => {
      throw new Error(ts.flattenDiagnosticMessageText(d.messageText, '\n'));
    },
  })!;
  // A virtual module that aliases every `<Name>Props`. Referencing a generic props interface
  // without arguments makes TypeScript apply its default type arguments (e.g. SelectProps<string>).
  const virtualPath = path.join(ROOT, 'src/extract/__props__.ts');
  const virtualText =
    `import type { ${COMPONENTS.map((c) => `${c}Props`).join(', ')} } from '@mantine/core';\n` +
    COMPONENTS.map((c) => `export type ${c}__Props = ${c}Props;`).join('\n') +
    '\n';
  const host = ts.createCompilerHost(parsed.options);
  const { getSourceFile, fileExists, readFile } = host;
  host.getSourceFile = (fileName, languageVersionOrOptions, ...rest) =>
    fileName === virtualPath
      ? ts.createSourceFile(fileName, virtualText, languageVersionOrOptions)
      : getSourceFile.call(host, fileName, languageVersionOrOptions, ...rest);
  host.fileExists = (f) => f === virtualPath || fileExists.call(host, f);
  host.readFile = (f) => (f === virtualPath ? virtualText : readFile.call(host, f));

  const program = ts.createProgram([virtualPath], parsed.options, host);
  const checker = program.getTypeChecker();
  const entrySymbol = checker.getSymbolAtLocation(program.getSourceFile(virtualPath)!)!;
  const exportsByName = new Map(checker.getExportsOfModule(entrySymbol).map((s) => [s.name, s]));

  function ownerOf(symbol: ts.Symbol): { owner: string; fromDom: boolean } {
    const decl = symbol.declarations?.[0];
    if (!decl) return { owner: '(synthetic)', fromDom: false };
    const fromDom = DOM_PATH.test(decl.getSourceFile().fileName);
    let node: ts.Node = decl.parent;
    if (ts.isTypeLiteralNode(node)) node = node.parent;
    const owner =
      (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) && node.name
        ? node.name.text
        : '(anonymous)';
    return { owner, fromDom };
  }

  function extract(component: string): ExtractResult {
    const exported = exportsByName.get(`${component}__Props`);
    if (!exported) throw new Error(`${component} is not in COMPONENTS or @mantine/core does not export ${component}Props`);
    const propsType = checker.getDeclaredTypeOfSymbol(exported);

    const properties: Record<string, Schema> = {};
    const required: string[] = [];
    const unmapped: UnmappedEntry[] = [];
    const excluded: Record<string, number> = {};
    const exclude = (label: string) => (excluded[label] = (excluded[label] ?? 0) + 1);

    for (const prop of checker.getPropertiesOfType(propsType)) {
      const { owner, fromDom } = ownerOf(prop);
      if (prop.name.startsWith('data-') || prop.name.startsWith('__')) {
        exclude('data-* / __internal');
        continue;
      }
      const keep = fromDom
        ? HTML_ATTRIBUTE_ALLOWLIST.has(prop.name)
        : !EXCLUDED_OWNERS.has(owner) || INHERITED_ALLOWLIST.has(prop.name);
      if (!keep) {
        exclude(fromDom ? 'HTML attributes (@types/react)' : owner);
        continue;
      }

      const ctx = {
        checker,
        component,
        path: [prop.name],
        depth: 0,
        closed: CLOSED_OPEN_UNIONS.has(prop.name),
        report: unmapped,
      };
      const type = checker.getTypeOfSymbol(prop);
      const schema = typeToSchema(type, ctx);
      if (schema === null) {
        unmapped.push({
          component,
          prop: prop.name,
          kind: 'callback',
          type: checker.typeToString(type, undefined, ts.TypeFormatFlags.NoTruncation).slice(0, 160),
        });
        continue;
      }
      properties[prop.name] = { ...describe(prop, checker), ...schema };
      if (!(prop.flags & ts.SymbolFlags.Optional)) required.push(prop.name);
    }

    if (CHILDREN[component] === 'slot' && !('children' in properties)) {
      properties.children = { description: 'Content rendered inside the component', ...NODE_REF };
    } else if (CHILDREN[component] === 'none') {
      delete properties.children;
    }

    const schema: Schema = {
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      $id: `mantine/${component}.props`,
      title: `${component} props`,
      description: `Props accepted by Mantine's ${component}. Generated from @mantine/core ${mantineVersion()}.`,
      type: 'object',
      additionalProperties: false,
      ...(required.length > 0 ? { required } : {}),
      properties,
      $defs: SHARED_DEFS,
    };
    return { component, schema, unmapped, excluded, included: Object.keys(properties) };
  }

  return { extract };
}
