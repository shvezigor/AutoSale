import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('.', import.meta.url));

const options = { cwd, stdio: 'inherit', shell: true };
const lock = readFileSync(new URL('package-lock.json', import.meta.url));
const digest = createHash('sha256').update(lock).digest('hex');
const marker = new URL('node_modules/.prototype-lock', import.meta.url);
if (!existsSync(marker) || readFileSync(marker, 'utf8') !== digest) {
  const result = spawnSync('npm ci --ignore-scripts --no-audit --no-fund', options);
  if (result.status !== 0) process.exit(result.status ?? 1);
  writeFileSync(marker, digest);
}
const server = spawn('npm run dev', options);
server.on('exit', code => process.exit(code ?? 1));
