import fs from 'node:fs';
import path from 'node:path';
import { COMPONENTS } from './config.js';
import { ROOT, createExtractor, mantineVersion, type ExtractResult } from './extract.js';
import type { UnmappedEntry } from './typeToSchema.js';

const outDir = path.join(ROOT, 'schemas/generated');
const reportDir = path.join(ROOT, 'reports');
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(reportDir, { recursive: true });

const only = process.argv.slice(2);
const names = only.length > 0 ? only : [...COMPONENTS];
const { extract } = createExtractor();

const results: ExtractResult[] = [];
for (const name of names) {
  const r = extract(name);
  results.push(r);
  fs.writeFileSync(path.join(outDir, `${name}.props.schema.json`), JSON.stringify(r.schema, null, 2) + '\n');
  console.log(`${name.padEnd(10)} ${String(r.included.length).padStart(3)} props, ${r.unmapped.length} unmapped`);
}

if (only.length === 0) writeReport(results);

function writeReport(rs: ExtractResult[]) {
  const all: UnmappedEntry[] = rs.flatMap((r) => r.unmapped);
  fs.writeFileSync(path.join(reportDir, 'unmapped.json'), JSON.stringify(all, null, 2) + '\n');

  const byKind = new Map<string, UnmappedEntry[]>();
  for (const e of all) byKind.set(e.kind, [...(byKind.get(e.kind) ?? []), e]);

  const lines: string[] = [
    '# Extractor report',
    '',
    `Generated from \`@mantine/core\` ${mantineVersion()}. Re-run with \`npm run extract\`.`,
    '',
    '## Prop types the extractor cannot map yet',
    '',
    '| Kind | Count | Examples |',
    '| --- | ---: | --- |',
  ];
  for (const [kind, entries] of [...byKind].sort((a, b) => b[1].length - a[1].length)) {
    const examples = entries
      .slice(0, 4)
      .map((e) => `\`${e.component}.${e.prop}\``)
      .join(', ');
    lines.push(`| ${kind} | ${entries.length} | ${examples} |`);
  }
  lines.push('', '## Per component', '', '| Component | Props kept | Unmapped | Inherited props left out |', '| --- | ---: | ---: | --- |');
  for (const r of rs) {
    const ex = Object.entries(r.excluded)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => `${k}: ${v}`)
      .join(', ');
    lines.push(`| ${r.component} | ${r.included.length} | ${r.unmapped.length} | ${ex} |`);
  }
  lines.push('', '## Every unmapped prop', '', '| Component | Prop | Kind | TypeScript type |', '| --- | --- | --- | --- |');
  for (const e of all) lines.push(`| ${e.component} | \`${e.prop}\` | ${e.kind} | \`${e.type.replace(/\|/g, '\\|')}\` |`);
  fs.writeFileSync(path.join(reportDir, 'unmapped.md'), lines.join('\n') + '\n');
  console.log(`\nWrote reports/unmapped.md (${all.length} entries)`);
}
