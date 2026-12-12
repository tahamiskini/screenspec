// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { withCode } from './inline-code.tsx';

describe('withCode', () => {
  it('turns backtick spans into code elements and drops the backticks', () => {
    const { container } = render(<p>{withCode('Sets `width: 100%` and `x`.')}</p>);
    expect([...container.querySelectorAll('code')].map((code) => code.textContent)).toEqual([
      'width: 100%',
      'x',
    ]);
    expect(container.textContent).toBe('Sets width: 100% and x.');
  });

  it('leaves text without backticks alone', () => {
    const { container } = render(<p>{withCode('Plain text')}</p>);
    expect(container.querySelector('code')).toBeNull();
    expect(container.textContent).toBe('Plain text');
  });
});
