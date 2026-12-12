import type { Spec } from '@screen-builder/spec';
import { describe, expect, it } from 'vitest';
import { emptySpec } from '../testing/mantine.ts';
import { type ActionStatus, statusLabel } from './status.ts';

const spec: Spec = emptySpec();
const edited: Spec = emptySpec();

const saved: ActionStatus = { text: 'Saved', spec };
const failed: ActionStatus = { text: 'Boom', error: true, spec };

describe('statusLabel', () => {
  const cases: [
    string,
    ActionStatus | undefined,
    Spec,
    boolean,
    string,
    ReturnType<typeof statusLabel>,
  ][] = [
    ['shown while the spec is the same', saved, spec, false, 'login', { text: 'Saved' }],
    [
      'falls back to unsaved after an edit',
      saved,
      edited,
      true,
      'login',
      { text: 'Unsaved changes' },
    ],
    [
      'falls back to all saved when clean',
      undefined,
      spec,
      false,
      'login',
      { text: 'All changes saved' },
    ],
    [
      'falls back to not saved yet without a name',
      undefined,
      spec,
      false,
      '',
      { text: 'Not saved yet' },
    ],
    ['keeps the error flag', failed, spec, true, 'login', { text: 'Boom', error: true }],
  ];
  it.each(cases)('%s', (_name, status, currentSpec, dirty, screenName, expected) => {
    expect(statusLabel(status, currentSpec, dirty, screenName)).toEqual(expected);
  });
});
