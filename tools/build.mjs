#!/usr/bin/env node
/**
 * node tools/build.mjs [--watch]
 *
 * static/ is copied verbatim into dist/ and esbuild bundles the JS and CSS entry points. dist/ is what gets symlinked into Foundry and zipped for release.
 */
import { promises as fs, watch as watchDir } from 'node:fs';
import path from 'node:path';
import esbuild from 'esbuild';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'dist');
const STATIC = path.join(ROOT, 'static');

const options = {
  bundle: true,
  entryPoints: {
    'scripts/module': path.join(ROOT, 'src/index.mjs'),
    'styles/module': path.join(ROOT, 'src/styles/module.css'),
  },
  format: 'esm',
  // Foundry persists sheet selections by class name; minified names would break them across builds.
  keepNames: true,
  logLevel: 'info',
  outdir: OUT,
  sourcemap: true,
  target: 'es2022',
};

const copyStatic = () => fs.cp(STATIC, OUT, { recursive: true });

export async function build() {
  await fs.rm(OUT, { force: true, recursive: true });
  await copyStatic();
  await esbuild.build({ ...options, minify: true });
}

/** Resolves after the initial build; esbuild and the static watcher keep running. */
export async function watch() {
  await copyStatic();
  const ctx = await esbuild.context(options);
  await ctx.rebuild();
  await ctx.watch();

  // esbuild only sees its own import graph, so static assets need their own watcher.
  // Debounced because fs.watch fires several events per save.
  let pending;
  watchDir(STATIC, { recursive: true }, () => {
    clearTimeout(pending);
    pending = setTimeout(() => copyStatic().catch(console.error), 50);
  });
}

if (import.meta.main) {
  if (process.argv.includes('--watch')) await watch();
  else await build();
}
