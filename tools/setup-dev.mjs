#!/usr/bin/env node
/**
 * node tools/setup-dev.mjs [appPath] [dataPath] [--force]
 *
 * Writes .env, symlinks dist/ into <data>/Data/modules/<id>, and symlinks Foundry's client/ and
 * common/ source into foundry/ so jsconfig.json can resolve Foundry types in the editor.
 * Paths fall back to .env, then to prompts. --force replaces existing links without asking.
 */
import fs from 'node:fs';
import path from 'node:path';
import { askQuestion, closeQuestions } from './askQuestion.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const envFile = path.join(ROOT, '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const { id } = JSON.parse(fs.readFileSync(path.join(ROOT, 'static', 'module.json'), 'utf8'));
const argv = process.argv.slice(2);
const force = argv.includes('--force') || argv.includes('-f');
const [argApp, argData] = argv.filter((a) => !a.startsWith('-'));

const appPath =
  argApp ||
  process.env.FOUNDRY_APPLICATION_PATH ||
  (await askQuestion('Absolute path to your Foundry application (resources/app/main.js): '));
const dataPath = (
  argData ||
  process.env.FOUNDRY_DATA_PATH ||
  (await askQuestion('Absolute path to your Foundry data directory (the folder containing "Data"): '))
).replace(/[\\/]Data[\\/]?$/, '');

const appRoot = path.dirname(appPath);
const modulesDir = path.join(dataPath, 'Data', 'modules');
for (const required of [appPath, modulesDir]) {
  if (!fs.existsSync(required)) {
    console.error(`❌ Not found: ${required}`);
    process.exit(1);
  }
}

const env = [`FOUNDRY_APPLICATION_PATH=${appPath}`, `FOUNDRY_DATA_PATH=${dataPath}`];
if (process.env.FOUNDRY_WORLD) env.push(`FOUNDRY_WORLD=${process.env.FOUNDRY_WORLD}`);
fs.writeFileSync(envFile, `${env.join('\n')}\n`);
console.log('✅ Wrote .env');

async function link(target, linkPath, label) {
  const stats = fs.lstatSync(linkPath, { throwIfNoEntry: false });
  if (stats) {
    if (stats.isSymbolicLink() && fs.readlinkSync(linkPath) === target) return;
    const kind = stats.isSymbolicLink() ? 'symlink' : stats.isDirectory() ? 'folder' : 'file';
    const replace = force || (await askQuestion(`${label}: a ${kind} already exists. Replace (y/n)? `)) === 'y';
    if (!replace) return console.log(`↷ Left ${label} in place`);
    fs.rmSync(linkPath, { force: true, recursive: true });
  }
  fs.symlinkSync(target, linkPath);
  console.log(`✅ Linked ${label} → ${target}`);
}

const dist = path.join(ROOT, 'dist');
fs.mkdirSync(dist, { recursive: true });
await link(dist, path.join(modulesDir, id), `Data/modules/${id}`);

fs.mkdirSync(path.join(ROOT, 'foundry'), { recursive: true });
for (const dir of ['client', 'common']) {
  await link(path.join(appRoot, dir), path.join(ROOT, 'foundry', dir), `foundry/${dir}`);
}

closeQuestions();
console.log('Done. Run "pnpm dev" to build, watch, and launch Foundry.');
