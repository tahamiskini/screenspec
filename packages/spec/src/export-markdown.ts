import { describeStack, STACK } from './builtins.ts';
import type { SpecIssue } from './issues.ts';
import { LAYOUTS, regionSpacing } from './layouts.ts';
import { isNode, type PropValue, type SlotItem, type Spec, type SpecNode } from './types.ts';

/**
 * A screen as Markdown, for people reviewing it and agents reading it: the layout's regions as headings, the
 * component tree as a nested list with props written like JSX attributes, and the issues at the end.
 * Pass the spec's current issues (from `validate`). The same input always gives the same text.
 */
export function toMarkdown(spec: Spec, issues: readonly SpecIssue[]): string {
  const { gap, padding } = regionSpacing(spec.layout);
  const lines = [
    `# ${spec.name}`,
    '',
    `${spec.designSystem.name} ${spec.designSystem.version} · layout ${spec.layout}`,
    '',
    `Each region stacks its items in a column with a ${gap}px gap and ${padding}px padding.`,
  ];
  for (const region of regionOrder(spec)) {
    const items = spec.regions[region] ?? [];
    lines.push('', `## ${region}`, '');
    lines.push(...(items.length > 0 ? itemLines(items, 0) : ['_Empty._']));
  }
  lines.push('', '## Issues', '');
  lines.push(...(issues.length > 0 ? issues.map(issueLine) : ['None.']));
  return `${lines.join('\n')}\n`;
}

/** The layout's regions in reading order, then any the layout doesn't know (the validator reports those). */
function regionOrder(spec: Spec): string[] {
  const known = LAYOUTS[spec.layout]?.regions ?? [];
  return [...known, ...Object.keys(spec.regions).filter((region) => !known.includes(region))];
}

function itemLines(items: readonly SlotItem[], depth: number): string[] {
  return items.flatMap((item) =>
    isNode(item) ? nodeLines(item, depth) : [bullet(depth, quote(item))],
  );
}

function nodeLines(node: SpecNode, depth: number): string[] {
  const props = Object.entries(node.props ?? {}).map(([name, value]) => attribute(name, value));
  const head = [
    `**${node.component}**`,
    ...(props.length > 0 ? [`\`${props.join(' ')}\``] : []),
    ...(node.component === STACK ? [`(${describeStack(node.props)})`] : []),
  ];
  const slots = Object.entries(node.slots ?? {});
  const [onlySlot] = slots;
  // A node whose only content is one text child reads best on one line, like <Button>Save</Button>
  if (slots.length === 1 && onlySlot?.[0] === 'children' && isSingleText(onlySlot[1])) {
    return [bullet(depth, [...head, quote(onlySlot[1][0] as string)].join(' '))];
  }
  const lines = [bullet(depth, head.join(' '))];
  for (const [slot, items] of slots) {
    if (slot === 'children') {
      lines.push(...itemLines(items, depth + 1));
    } else if (isSingleText(items)) {
      lines.push(bullet(depth + 1, `${slot}: ${quote(items[0] as string)}`));
    } else {
      lines.push(bullet(depth + 1, `${slot}:`), ...itemLines(items, depth + 2));
    }
  }
  return lines;
}

function isSingleText(items: readonly SlotItem[]): boolean {
  return items.length === 1 && typeof items[0] === 'string';
}

/** Like a JSX attribute: `required`, `variant="light"`, `order={2}`. */
function attribute(name: string, value: PropValue): string {
  if (value === true) return name;
  if (typeof value === 'string') return `${name}=${JSON.stringify(value)}`;
  return `${name}={${JSON.stringify(value)}}`;
}

function issueLine(issue: SpecIssue): string {
  const where = issue.path ? `\`${issue.path}\`` : 'spec';
  const fix = issue.suggestion ? ` (${issue.suggestion})` : '';
  return `- ${where}: ${issue.message}${fix}`;
}

function bullet(depth: number, text: string): string {
  return `${'  '.repeat(depth)}- ${text}`;
}

function quote(text: string): string {
  return JSON.stringify(text);
}
