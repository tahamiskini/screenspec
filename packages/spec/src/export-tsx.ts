import type { ImportRef } from '@screen-builder/catalog';
import { LAYOUTS } from './layouts.ts';
import { isNode, type PropValue, type SlotItem, type Spec, type SpecNode } from './types.ts';

/** How to import each component, by catalog name. A component map's `components` fits this shape. */
export type ImportTable = Readonly<Record<string, { readonly import: ImportRef }>>;

const WIDTH = 100;

/** HTML elements for regions with a matching meaning; others are a `div`. */
const REGION_ELEMENTS: Readonly<Record<string, string>> = {
  header: 'header',
  main: 'main',
  sidebar: 'aside',
  footer: 'footer',
};

/**
 * A screen as a React component file: real imports from the component map, the layout as a plain CSS grid,
 * and each node as JSX with its props. Events, data and routing are left for the developer or agent to
 * connect. The same input always gives the same file. A component missing from `imports` becomes a comment.
 */
export function toTsx(spec: Spec, imports: ImportTable): string {
  const used = new Map<string, Set<string>>();
  const printer: Printer = { imports, used };
  const name = componentName(spec.name);
  const { areas, columns, regions } = grid(spec);

  const body = [
    '    <div',
    '      style={{',
    "        display: 'grid',",
    `        gridTemplateAreas: ${js(areas)},`,
    `        gridTemplateColumns: ${js(columns)},`,
    '      }}',
    '    >',
    ...regions.flatMap((region) => regionLines(printer, region, spec.regions[region] ?? [])),
    '    </div>',
  ];

  return [
    ...importLines(used),
    '',
    '/**',
    ` * The ${comment(JSON.stringify(spec.name))} screen from Screen Builder (${comment(`${spec.designSystem.name} ${spec.designSystem.version}`)}).`,
    ` * Layout ${comment(spec.layout)}: ${regions.map(comment).join(', ')}. Events, data and routing are left to connect.`,
    ' */',
    `export function ${name}() {`,
    '  return (',
    ...body,
    '  );',
    '}',
    '',
  ].join('\n');
}

interface Printer {
  readonly imports: ImportTable;
  /** Import names used so far, by module. */
  readonly used: Map<string, Set<string>>;
}

/** The layout's grid, or one region per row for a layout the validator would reject. */
function grid(spec: Spec): { areas: string; columns: string; regions: readonly string[] } {
  const layout = LAYOUTS[spec.layout];
  if (layout) return { areas: layout.areas, columns: layout.columns, regions: layout.regions };
  const regions = Object.keys(spec.regions);
  return {
    areas: regions.map((region) => `"${region}"`).join(' '),
    columns: 'minmax(0, 1fr)',
    regions,
  };
}

function regionLines(printer: Printer, region: string, items: readonly SlotItem[]): string[] {
  const tag = REGION_ELEMENTS[region] ?? 'div';
  const open = `${tag} style={{ gridArea: ${js(region)} }}`;
  if (items.length === 0) return [`      <${open} />`];
  return [
    `      <${open}>`,
    ...items.flatMap((item) => itemLines(printer, item, 8)),
    `      </${tag}>`,
  ];
}

function itemLines(printer: Printer, item: SlotItem, indent: number): string[] {
  return isNode(item) ? nodeLines(printer, item, indent) : [`${pad(indent)}${jsxText(item)}`];
}

function nodeLines(printer: Printer, node: SpecNode, indent: number): string[] {
  const tag = use(printer, node.component);
  if (!tag) return [`${pad(indent)}{/* ${comment(node.component)} is not in the component map */}`];

  const attributes = [
    ...Object.entries(node.props ?? {}).map(([name, value]) => propAttribute(name, value)),
    ...Object.entries(node.slots ?? {})
      .filter(([slot]) => slot !== 'children')
      .map(([slot, items]) => slotAttribute(printer, slot, items)),
  ];
  const children = node.slots?.children ?? [];
  const head = [tag, ...attributes].join(' ');
  const at = pad(indent);

  if (children.length === 0) {
    const line = `${at}<${head} />`;
    return line.length <= WIDTH ? [line] : [...openTag(tag, attributes, indent), `${at}/>`];
  }
  const [first] = children;
  if (children.length === 1 && typeof first === 'string') {
    const line = `${at}<${head}>${jsxText(first)}</${tag}>`;
    if (line.length <= WIDTH) return [line];
  }
  const opening = `${at}<${head}>`;
  return [
    ...(opening.length <= WIDTH ? [opening] : [...openTag(tag, attributes, indent), `${at}>`]),
    ...children.flatMap((item) => itemLines(printer, item, indent + 2)),
    `${at}</${tag}>`,
  ];
}

/** An opening tag with one attribute per line, without its closing `>` or `/>`. */
function openTag(tag: string, attributes: readonly string[], indent: number): string[] {
  return [
    `${pad(indent)}<${tag}`,
    ...attributes.map((attribute) => `${pad(indent + 2)}${attribute}`),
  ];
}

/** A named slot is a prop: text as a string, components as JSX on one line. */
function slotAttribute(printer: Printer, slot: string, items: readonly SlotItem[]): string {
  const [first] = items;
  if (items.length === 1 && typeof first === 'string') return propAttribute(slot, first);
  const parts = items.map((item) =>
    isNode(item) ? nodeLines(printer, item, 0).join(' ') : jsxText(item),
  );
  return `${slot}={${parts.length === 1 ? parts[0] : `<>${parts.join('')}</>`}}`;
}

/** Like JSX is usually written: `required`, `variant="light"`, `order={2}`. */
function propAttribute(name: string, value: PropValue): string {
  if (value === true) return name;
  if (typeof value === 'string' && !/["&\\\n]/.test(value)) return `${name}="${value}"`;
  return `${name}={${js(value)}}`;
}

/** Text as a JSX child, or as a string expression when JSX would change or reject it. */
function jsxText(text: string): string {
  return /^\s|\s$|[{}<>&\n]/.test(text) || text === '' ? `{${js(text)}}` : text;
}

/** A JavaScript literal in the usual style: single quotes, `{ key: value }`. */
function js(value: PropValue): string {
  if (typeof value === 'string')
    return `'${value.replace(/[\\']/g, '\\$&').replace(/\n/g, '\\n')}'`;
  if (value === null || typeof value !== 'object') return String(value);
  if (Array.isArray(value)) return `[${value.map(js).join(', ')}]`;
  const entries = Object.entries(value).map(([key, item]) => `${propertyKey(key)}: ${js(item)}`);
  return entries.length > 0 ? `{ ${entries.join(', ')} }` : '{}';
}

function propertyKey(key: string): string {
  return /^[A-Za-z_$][\w$]*$/.test(key) ? key : js(key);
}

/** Records the import a component needs and returns how to write it, e.g. "Table.Thead". */
function use(printer: Printer, component: string): string | undefined {
  const ref = printer.imports[component]?.import;
  if (!ref) return undefined;
  const names = printer.used.get(ref.from) ?? new Set<string>();
  printer.used.set(ref.from, names.add(ref.name));
  return ref.member ? `${ref.name}.${ref.member}` : ref.name;
}

function importLines(used: ReadonlyMap<string, ReadonlySet<string>>): string[] {
  return [...used.keys()].sort().flatMap((from) => {
    const names = [...(used.get(from) ?? [])].sort();
    const line = `import { ${names.join(', ')} } from '${from}';`;
    if (line.length <= WIDTH) return [line];
    return ['import {', ...names.map((name) => `  ${name},`), `} from '${from}';`];
  });
}

/** "Team members" → "TeamMembersScreen". */
function componentName(screen: string): string {
  const words = screen.match(/[A-Za-z0-9]+/g) ?? [];
  const base = words.map((word) => word[0]?.toUpperCase() + word.slice(1)).join('');
  const name = /^[A-Za-z]/.test(base) ? base : `Screen${base}`;
  return name.endsWith('Screen') ? name : `${name}Screen`;
}

/** Keeps user text from closing a comment early. */
function comment(text: string): string {
  return text.replaceAll('*/', '*\\/');
}

function pad(indent: number): string {
  return ' '.repeat(indent);
}
