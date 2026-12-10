import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import Ajv2020 from 'ajv/dist/2020.js';
import { COMPONENTS } from './config.js';
import { ROOT } from './extract.js';

const ajv = new Ajv2020({ strict: true, allErrors: true });
ajv.addKeyword('x-default');
ajv.addKeyword('x-unmapped');

const validators = new Map<string, ReturnType<typeof ajv.compile>>();
for (const name of COMPONENTS) {
  const file = path.join(ROOT, 'schemas/generated', `${name}.props.schema.json`);
  validators.set(name, ajv.compile(JSON.parse(fs.readFileSync(file, 'utf8'))));
}
console.log(`${validators.size} generated schemas compile under Ajv (draft 2020-12, strict)`);

const ok = (name: string, props: unknown) => assert.equal(validators.get(name)!(props), true, `${name} should accept ${JSON.stringify(props)}`);
const bad = (name: string, props: unknown) => assert.equal(validators.get(name)!(props), false, `${name} should reject ${JSON.stringify(props)}`);

ok('Button', { variant: 'filled', size: 'md', loading: true, children: 'Save' });
ok('Button', { color: '#ff0000', radius: 12, fullWidth: true });
ok('Button', { children: { component: 'Text', children: 'nested node' } });
bad('Button', { variant: 'neon' });
bad('Button', { size: 'huge' });
bad('Button', { loading: 'yes' });
bad('Button', { notAProp: 1 });
ok('Title', { order: 2, children: 'Sign in' });
bad('Title', { order: 7 });
ok('Select', { data: ['a', { label: 'B', value: 'b' }], value: null });
bad('Select', { data: [{ label: 'missing value' }] });
console.log('spot checks passed (valid specs accepted, invalid ones rejected)');
