import { IR_VERSION } from '@screen-builder/catalog';
import { describe, expect, it } from 'vitest';
import { SPEC_VERSION, SUPPORTED_IR_VERSION } from './index.ts';

describe('spec package', () => {
  it('resolves its workspace dependency on catalog', () => {
    expect(SUPPORTED_IR_VERSION).toBe(IR_VERSION);
  });

  it('starts at spec version 1', () => {
    expect(SPEC_VERSION).toBe(1);
  });
});
