import { Button } from '@mantine/core';

/**
 * The "2nd draft *\/ screen" screen from Screen Builder (mantine 9.9.0).
 * Layout single-column: header, main. Events, data and routing are left to connect.
 */
export function Screen2ndDraftScreen() {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateAreas: '"header" "main"',
        gridTemplateColumns: 'minmax(0, 1fr)',
        gap: 12,
      }}
    >
      <header
        style={{
          gridArea: 'header',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          padding: 16,
        }}
      >
        <Button
          variant="outline"
          color={'say "hi"'}
          gradient={{ from: 'a very long color name', to: 'another one that\'s long' }}
        >
          {'{braces} & <angles>'}
        </Button>
        {/* Missing is not in the component map */}
        {' padded '}
      </header>
      <main
        style={{
          gridArea: 'main',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          padding: 16,
        }}
      />
    </div>
  );
}
