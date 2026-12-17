import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/** The `kite-ui` fixture's `node_modules`, which holds React and its types. */
export const REACT_MODULES = path.resolve(
  import.meta.dirname,
  '../../../../fixtures/kite-ui/node_modules',
);

/**
 * A library folder in a temporary directory, with the files given (path to text) and React's types linked
 * in from the fixture, as a library checked out and installed would have them.
 */
export function makeLibrary(files: Readonly<Record<string, string>>): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'generic-inspect-'));
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    writeFileSync(path.join(dir, file), text);
  }
  symlinkSync(REACT_MODULES, path.join(dir, 'node_modules'));
  return dir;
}

/** A library that exercises every shape the inspector reads: see the test for what each file stands for. */
export const ACME_LIBRARY: Readonly<Record<string, string>> = {
  'package.json': JSON.stringify({
    name: 'acme-ui',
    version: '2.0.1',
    exports: {
      '.': { types: './dist/index.d.ts', import: './dist/index.js' },
      './tooltip': './dist/tooltip.d.ts',
      './styles.css': './dist/styles.css',
      './fonts.css': './dist/fonts.css',
      './icons/*': './dist/icons/*.js',
      './package.json': './package.json',
    },
  }),
  'dist/index.d.ts': `
    import type { Component, ForwardRefExoticComponent, MemoExoticComponent, ReactNode, RefAttributes, ComponentPropsWithoutRef } from 'react';
    export interface ButtonProps extends ComponentPropsWithoutRef<'button'> {
      variant?: 'solid' | 'outline' | (string & {});
      size?: 'sm' | 'md';
      asChild?: boolean;
      children?: ReactNode;
    }
    export declare const Button: ForwardRefExoticComponent<ButtonProps & RefAttributes<HTMLButtonElement>>;
    export declare const Badge: MemoExoticComponent<(props: { tone?: 'info' | 'warn'; children?: ReactNode }) => JSX.Element>;
    export declare function Card(props: { padding?: 'sm' | 'lg'; children?: ReactNode }): JSX.Element;
    export declare namespace Card {
      function Section(props: { title?: string; children?: ReactNode }): JSX.Element;
    }
    export declare function CardFooter(props: { children?: ReactNode }): JSX.Element;
    export declare function AcmeThemeProvider(props: { mode?: 'light' | 'dark'; children?: ReactNode }): JSX.Element;
    export declare function createAcmeTheme(options: { accent: string }): { accent: string };
    export declare function useAcmeTheme(): { accent: string };
    export declare const VERSION: string;
    export declare class Legacy extends Component<{ label?: string }> {}
    export type { ButtonProps as Props };
  `,
  'dist/tooltip.d.ts': `
    import type { ReactNode } from 'react';
    declare function Tooltip(props: { label: string; children?: ReactNode }): JSX.Element;
    export default Tooltip;
  `,
  'dist/styles.css': 'body {}',
  'dist/fonts.css': '@font-face {}',
};
