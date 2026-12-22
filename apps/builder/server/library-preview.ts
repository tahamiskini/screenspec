/**
 * The wizard's live preview of an installed npm package (ADR 34). The package's files can't be served to the
 * browser as they are: Vite does not pre-bundle what is imported through `/@fs/`, so a CommonJS dependency of
 * the library (MUI's `hoist-non-react-statics`) has no default export there; and letting Vite's dependency
 * optimizer discover the package at run time reloads the whole page, losing the wizard's answers. Instead the
 * dev server builds one ESM bundle per request with Vite's own bundler: the modules the preview needs and the
 * design system's `frame.tsx`, sharing one copy of every dependency (a theme provider in the frame and a
 * component from the library must share their React context), with React left for the builder's own copy.
 */
import { existsSync, mkdirSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { build, type Plugin } from 'vite';

/** A module specifier a bundle may import: a package name with an optional subpath, never a path. */
const SPECIFIER = /^(?:@[a-z0-9~][a-z0-9._~-]*\/)?[a-z0-9~][a-z0-9._~-]*(?:\/[A-Za-z0-9._-]+)*$/;

/** Whether `specifier` is a package specifier (`@mui/material`, `ui/avatar`) and not a path such as `../x`. */
export function isPackageSpecifier(specifier: string): boolean {
  return SPECIFIER.test(specifier) && !specifier.split('/').includes('..');
}

/** What one bundle holds. */
export interface BundleRequest {
  /** The repository root. */
  readonly root: string;
  /** The design system's name: its folder `design-systems/<name>/`, where the package is installed. */
  readonly name: string;
  /** The package specifiers to export, as `modules[specifier]`. */
  readonly modules: readonly string[];
  /** Whether to include the folder's `frame.tsx` as `Frame`. */
  readonly frame: boolean;
}

const EXTERNAL = [
  'react',
  'react-dom',
  'react-dom/client',
  'react/jsx-runtime',
  'react/jsx-dev-runtime',
];

/** What Vite resolves an optional peer dependency that is not installed to: `<this>:<peer>:<importer>`. */
const MISSING_PEER = '__vite-optional-peer-dep:';

/**
 * Vite's stand-in for a missing optional peer exports only a default, so a named import from one
 * (`import { styled } from 'peer'`) would fail the whole build. This stand-in is CommonJS, which has every
 * name, and throws the same message when the module that needs the peer is loaded.
 */
function missingPeers(): Plugin {
  const PREFIX = '\0missing-peer:';
  return {
    name: 'screen-builder:missing-peers',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      const found = await this.resolve(source, importer, { ...options, skipSelf: true });
      if (!found?.id.startsWith(MISSING_PEER)) return null;
      return PREFIX + found.id.slice(MISSING_PEER.length);
    },
    load(id) {
      if (!id.startsWith(PREFIX)) return null;
      const [peer, importer] = id.slice(PREFIX.length).split(':');
      const message = `Could not resolve "${peer}" imported by "${importer}": it is an optional peer dependency that is not installed.`;
      return `module.exports = {};\nthrow new Error(${JSON.stringify(message)});\n`;
    },
  };
}

const cache = new Map<string, { readonly key: string; readonly code: Promise<string> }>();

/**
 * What a bundle is made from: when `frame.tsx` changed, and where each package really is (pnpm's folder names
 * hold the version), so editing the frame or installing another version builds it again.
 */
function stamp(dir: string, request: BundleRequest): string {
  const frame = path.join(dir, 'frame.tsx');
  const packages = new Set(
    request.modules.map((id) => id.split('/', id.startsWith('@') ? 2 : 1).join('/')),
  );
  return [
    request.frame && existsSync(frame) ? String(statSync(frame).mtimeMs) : '',
    ...[...packages].map((name) => {
      const link = path.join(dir, 'node_modules', name);
      return existsSync(link) ? realpathSync(link) : '';
    }),
  ].join('|');
}

/**
 * The code of the bundle for `request`: an ES module exporting `modules` (the namespace of each package
 * specifier that loads), `failures` (why each of the others did not, such as a missing optional peer
 * dependency) and, when the folder has a `frame.tsx`, its `Frame`. Cached until `frame.tsx` or an
 * installed version changes.
 * Rejects with the bundler's message when something does not bundle.
 */
export function libraryBundle(request: BundleRequest): Promise<string> {
  const dir = path.join(request.root, 'design-systems', request.name);
  const id = `${dir}|${request.modules.join(',')}|${request.frame}`;
  const key = stamp(dir, request);
  const cached = cache.get(id);
  if (cached?.key === key) return cached.code;
  const code = bundle(dir, request);
  cache.set(id, { key, code });
  // A failed build is not kept: the next request tries again
  code.catch(() => cache.delete(id));
  return code;
}

async function bundle(dir: string, request: BundleRequest): Promise<string> {
  const hasFrame = request.frame && existsSync(path.join(dir, 'frame.tsx'));
  // The entry sits in the folder's node_modules, so the package resolves from where pnpm installed it
  const scratch = path.join(dir, 'node_modules', '.screen-builder-preview');
  mkdirSync(scratch, { recursive: true });
  const entry = path.join(scratch, 'entry.mjs');
  writeFileSync(
    entry,
    [
      ...(hasFrame ? ["export { Frame } from '../../frame.tsx';"] : []),
      'export const modules = {};',
      'export const failures = {};',
      // Each module is loaded on its own: one that throws (a subpath that imports an optional peer which is
      // not installed) must not take the others down with it
      'async function load(specifier, importer) {',
      '  try { modules[specifier] = await importer(); }',
      '  catch (error) { failures[specifier] = error instanceof Error ? error.message : String(error); }',
      '}',
      'await Promise.all([',
      ...request.modules.map((specifier) => {
        const literal = JSON.stringify(specifier);
        return `  load(${literal}, () => import(${literal})),`;
      }),
      ']);',
      '',
    ].join('\n'),
  );
  const output = await build({
    configFile: false,
    root: dir,
    logLevel: 'silent',
    plugins: [missingPeers()],
    define: { 'process.env.NODE_ENV': '"development"' },
    build: {
      write: false,
      minify: false,
      sourcemap: false,
      target: 'esnext',
      lib: { entry, formats: ['es'], fileName: 'bundle' },
      rollupOptions: { external: EXTERNAL, output: { codeSplitting: false } },
    },
  });
  const outputs = Array.isArray(output) ? output : [output];
  const chunk = outputs
    .flatMap((result) => ('output' in result ? result.output : []))
    .find((file) => file.type === 'chunk');
  if (chunk?.type !== 'chunk') throw new Error('The bundler produced no code.');
  return chunk.code;
}
