import { describe, expect, it } from 'vitest';
import { referenceTsx } from './reference-tsx.ts';
import { scoreCode } from './score-code.ts';
import { designSystems, readGoldenTsx, readScreen } from './testing/design-systems.ts';

const BUILT = { typecheck: true, build: true };

describe.each(['login', 'team-members', 'shadcn-login'])('the fake agent on %s', (name) => {
  const spec = readScreen(name);
  const design = designSystems[spec.designSystem.name];
  if (!design) throw new Error(`No test design system for ${spec.designSystem.name}`);

  it("writes the builder's golden export", () => {
    expect(referenceTsx(spec, design.catalog)).toBe(readGoldenTsx(name));
  });

  it('scores 100 on every score when it builds', () => {
    const { gated, score } = scoreCode(spec, design.catalog, readGoldenTsx(name), BUILT);
    expect(gated).toMatchObject({ components: 100, props: 100, invalidProps: 100, spacing: 100 });
    expect(score.differences).toEqual([]);
  });
});

describe('scoreCode', () => {
  const spec = readScreen('login');
  const design = designSystems.mantine;

  it('gates the scores to 0 when the build failed, and keeps the ungated score', () => {
    const failed = scoreCode(spec, design?.catalog as never, readGoldenTsx('login'), {
      typecheck: true,
      build: false,
    });
    expect(failed.gated).toEqual({ components: 0, props: 0, invalidProps: 0, spacing: 0 });
    expect(failed.score.components).toBe(100);
    expect(failed.extracted.regions).not.toEqual({});
  });
});
