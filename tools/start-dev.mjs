#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { watch } from './build.mjs';

const envFile = path.resolve(import.meta.dirname, '..', '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const { FOUNDRY_APPLICATION_PATH: appPath, FOUNDRY_DATA_PATH: dataPath, FOUNDRY_WORLD: world } = process.env;
if (!appPath || !dataPath) {
  console.error('❌ FOUNDRY_APPLICATION_PATH and FOUNDRY_DATA_PATH must be set. Run "pnpm dev:setup".');
  process.exit(1);
}

await watch();

const args = [appPath, `--dataPath=${dataPath}`, '--hotReload', '--noupnp'];
if (world) args.push(`--world=${world}`);
const foundry = spawn(process.execPath, args, { stdio: 'inherit' });

// Ctrl-C reaches Foundry too; stay alive until it finishes shutting down.
process.on('SIGINT', () => {});
process.on('SIGTERM', () => foundry.kill('SIGTERM'));
foundry.on('exit', (code) => process.exit(code ?? 0));
