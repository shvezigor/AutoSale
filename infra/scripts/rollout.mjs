import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { isDeepStrictEqual } from 'node:util';

const root = fileURLToPath(new URL('../../', import.meta.url));
const services = ['api', 'web', 'worker'];
const targets = [...services, 'migrate', 'database_roles'];
const revision = 'org.opencontainers.image.revision';

function command(bin, args, input, cwd = root) {
  try {
    return execFileSync(bin, args, { cwd, input, encoding: 'utf8', windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 16 * 1024 * 1024 }).trim();
  } catch {
    // Compose config, inspect, migration logs and URLs can contain credentials.
    throw new Error(`${bin} ${args[0]} failed. Inspect the deployment host locally.`);
  }
}
function check(ok, message) {
  if (!ok) throw new Error(message);
}

export function routeConfig(config, names) {
  const copy = structuredClone(config);
  const seen = new Set();
  function visit(value) {
    if (!value || typeof value !== 'object') return;
    if (value.handler === 'reverse_proxy') {
      for (const upstream of value.upstreams ?? []) {
        for (const [key, port] of [['api', 3001], ['web', 3000]]) {
          if (upstream.dial !== `${key}:${port}`) continue;
          upstream.dial = `${names[key]}:${port}`;
          seen.add(key);
        }
      }
    }
    Object.values(value).forEach(visit);
  }
  visit(copy.apps.http.servers);
  check(seen.size === 2, 'Unexpected Caddy upstreams. Check for a previous interrupted rollout.');
  return copy;
}

export async function checkEdge(origin) {
  for (const path of ['/health/live', '/login']) {
    const response = await fetch(new URL(path, origin), {
      redirect: 'manual', signal: AbortSignal.timeout(8000), headers: { 'cache-control': 'no-cache', connection: 'close' },
    });
    const body = await response.text();
    if (response.status !== 200) {
      const detail = response.status === 530 ? /(?:error(?: code)?[:\s]*|>)(1\d{3})\b/i.exec(body)?.[1] : null;
      throw new Error(`Edge ${path} HTTP ${response.status} at ${new Date().toISOString()}` +
        (detail ? ` Cloudflare ${detail}` : ''));
    }
    check(path === '/login' ? /<html/i.test(body) : JSON.parse(body).status === 'ok', 'Unexpected edge response');
  }
}

// This runs inside a candidate container, never against a public diagnostics endpoint.
export const dependencyProbe = `
const db = require('@autosale/database').createPrismaClient(process.env.DATABASE_URL);
const Redis = require('node:module').createRequire(require.resolve('bullmq'))('ioredis');
const redis = new Redis(process.env.REDIS_URL, {
  lazyConnect: true, connectTimeout: 3000, commandTimeout: 3000, retryStrategy: () => null,
});
redis.on('error', () => {});
setTimeout(() => process.exit(1), 8000).unref();
(async () => {
  await redis.connect();
  if (await redis.ping() !== 'PONG') throw Error();
  const result = await db.$queryRawUnsafe('SELECT 1 AS ok');
  if (result[0].ok !== 1) throw Error();
})().catch(() => process.exitCode = 1).finally(async () => {
  redis.disconnect();
  await db.$disconnect();
});
`;

const webProbe = `
(async () => {
  for (const [url, expected] of [['http://127.0.0.1:3000/login', 200],
    [process.env.API_INTERNAL_URL + '/health/live', 200],
    [process.env.API_INTERNAL_URL + '/api/auth/session', 401]]) {
    const r = await fetch(url, {redirect:'manual', signal:AbortSignal.timeout(6000)});
    if (r.status !== expected) throw Error();
    await r.arrayBuffer();
  }
})().catch(() => process.exitCode = 1);
`;

export function deployment({ cwd = root, project = 'autosale', envFile, sha, origin, drainMs = 15000,
  waitMs = 240000, probe = dependencyProbe, edge = checkEdge, stage = console.log }) {
  const docker = (...args) => command('docker', args);
  const inspect = name => JSON.parse(docker('inspect', name))[0];
  const base = ['compose', '--env-file', envFile, '-p', project, '-f', 'compose.yaml'];
  if (existsSync(resolve(cwd, 'secrets/google-service-account.json'))) base.push('-f', 'compose.google-sheets.yaml');
  const dc = (...args) => command('docker', [...base, ...args], undefined, cwd);
  const imageName = s => `${project}-${s}:${sha}`;
  const service = s => `${project}-${s}-1`;
  const uuid = randomUUID().slice(0, 10);
  const temporary = { web: `${project}-web-${uuid}`, api: `${project}-api-${uuid}` };
  const previous = {}, next = {};
  const compose = (images, ...args) => {
    const overrides = Object.fromEntries(Object.entries(images).map(([s, image]) => [s, { image }]));
    return command('docker', [...base, '-f', '-', ...args], JSON.stringify({ services: overrides }), cwd);
  };
  function prepare() {
    check(!docker('ps', '-q', '--filter', 'label=com.docker.compose.project=' + project),
      'Build on a separate Docker engine. Live services detected.');
    for (const s of targets) {
      stage('Building ' + s);
      const override = { services: { [s]: { image: imageName(s), build: { labels: { [revision]: sha } } } } };
      command('docker', [...base, '-f', '-', 'build', s], JSON.stringify(override), cwd);
    }
  }


  function lockRelease() {
    const name = project + '-release-lock';
    check(!docker('ps', '-aq', '--filter', `name=^/${name}$`), 'Another rollout or recovery owns ' + name);
    // Docker atomically reserves the name even across different Git worktrees.
    return docker('create', '--name', name, '--network', 'none', '--entrypoint', '/bin/true', inspect(proxy).Image);
  }

  function preflight() {
    const cfg = JSON.parse(dc('--profile', 'tools', 'config', '--format', 'json')).services;
    const owner = cfg.migrate.environment.DATABASE_URL;
    check(owner && cfg.api.environment.DATABASE_URL !== cfg.worker.environment.DATABASE_URL,
      'Distinct migration and runtime database roles required');
    for (const s of ['api', 'worker']) {
      const url = cfg[s].environment.DATABASE_URL;
      check(url && new URL(url).username === 'autosale_' + s && new URL(url).username !== new URL(owner).username,
        'Invalid database role for ' + s);
    }
    for (const s of targets) {
      const image = imageName(s);
      check(docker('image', 'ls', '-q', image), 'Missing staged image ' + image + '. Prepare the release first.');
      const built = JSON.parse(docker('image', 'inspect', image))[0];
      check(built.Config.Labels?.[revision] === sha, 'Incorrect build revision for ' + s);
      next[s] = image;
    }
    for (const s of services) {
      const running = inspect(service(s));
      check(running.State.Health?.Status === 'healthy', 'Unhealthy current ' + s);
      const env = new Map(running.Config.Env.map(v => [v.slice(0, v.indexOf('=')), v.slice(v.indexOf('=') + 1)]));
      for (const [key, value] of Object.entries(cfg[s].environment)) {
        check(env.get(key) === value, 'Configuration drift in ' + s + '. Use a separate configuration rollout.');
      }
      previous[s] = `${project}-${s}:rollback-${uuid}`;
      docker('tag', running.Image, previous[s]);
    }
  }
  const proxy = service('proxy');
  const current = () => JSON.parse(docker('exec', proxy, 'wget', '-qO-', 'http://127.0.0.1:2019/config/'));
  function switchTo(from, to) {
    check(isDeepStrictEqual(current(), from), 'Caddy changed during rollout');
    command('docker', ['exec', '-i', proxy, 'caddy', 'reload', '--config', '-'], JSON.stringify(to));
    check(isDeepStrictEqual(current(), to), 'Caddy did not confirm route switch');
  }
  async function ready(name, s, images) {
    const expected = docker('image', 'inspect', images[s], '--format', '{{.Id}}');
    const deadline = Date.now() + waitMs;
    do {
      const state = inspect(name);
      check(state.State.Running && state.Image === expected, 'Unexpected running image for ' + s);
      if (state.State.Health?.Status === 'healthy') {
        docker('exec', name, 'node', '-e', s === 'web' ? webProbe : probe);
        return;
      }
      await sleep(1000);
    } while (Date.now() < deadline);
    throw new Error('Readiness timed out for ' + name);
  }
  async function replace(s, images) {
    stage('Starting ' + s);
    compose(images, 'up', '-d', '--no-deps', '--no-build', '--pull', 'never', '--timeout', '120',
      '--wait', '--wait-timeout', String(Math.ceil(waitMs / 1000)), s);
    await ready(service(s), s, images);
  }

  async function rollout() {
    const lock = lockRelease();
    const started = [];
    let safe = true;
    try {
      stage('Checking existing deployment and staged images');
      preflight();
      const original = current();
      const bridge = routeConfig(original, temporary);
      await edge(origin);
      for (const s of ['migrate', 'database_roles']) {
        stage('Running ' + s);
        compose(next, 'run', '--rm', '-T', '--no-deps', '--pull', 'never', s);
      }
      // No --use-aliases. A cold container must never answer as api or web.
      for (const s of ['api', 'web']) {
        stage('Warming ' + s);
        const env = s === 'web' ? ['-e', 'API_INTERNAL_URL=http://' + temporary.api + ':3001'] : [];
        const id = compose(next, 'run', '-d', '--rm', '--no-deps', '--pull', 'never', '--name', temporary[s], ...env, s);
        check(/^[\da-f]{64}$/.test(id), 'Unknown candidate ID');
        started.push(id);
        await ready(temporary[s], s, next);
      }
      await edge(origin);
      const changed = [];
      safe = false;
      try {
        stage('Switching to warm pair');
        switchTo(original, bridge);
        await edge(origin);
        await sleep(drainMs);
        for (const s of services) {
          changed.push(s);
          await replace(s, next);
        }
        await edge(origin);
        switchTo(bridge, original);
        await edge(origin);
      } catch (error) {
        stage('Restoring previous release');
        // Reload may have succeeded even if its CLI response was lost.
        if (changed.length && isDeepStrictEqual(current(), original)) {
          switchTo(original, bridge);
          await sleep(drainMs);
        }
        for (const s of changed) await replace(s, previous);
        if (isDeepStrictEqual(current(), bridge)) switchTo(bridge, original);
        check(isDeepStrictEqual(current(), original), 'Unexpected routes during recovery');
        await edge(origin);
        safe = true;
        await sleep(drainMs);
        throw error;
      }
      await sleep(drainMs);
      safe = true;
      stage('Verified release ' + sha);
    } finally {
      if (safe) {
        for (const id of started.reverse()) docker('stop', '-t', '30', id);
        docker('rm', '-v', lock);
      } else {
        stage('Recovery incomplete. Retaining candidates and lock for manual recovery: ' + uuid);
      }
    }
  }
  return { prepare, rollout };
}

async function main() {
  const [mode, file] = process.argv.slice(2);
  check(['prepare', 'rollout'].includes(mode) && file, 'Usage: node infra/scripts/rollout.mjs prepare|rollout ENV_FILE');
  const sha = command('git', ['rev-parse', 'HEAD']);
  check(!command('git', ['status', '--porcelain', '--untracked-files=normal']), 'A clean checkout is required');
  const origin = process.env.DEPLOY_HEALTHCHECK_URL || 'https://sales-aito.com';
  check(['https:', 'http:'].includes(new URL(origin).protocol), 'Expected an HTTP health URL');
  if (mode === 'rollout' && process.platform === 'win32') {
    try {
      command('pwsh.exe', ['-NoProfile', '-NonInteractive', '-File',
        resolve(root, 'infra/scripts/check-release-memory.ps1')]);
    } catch {
      throw new Error('Windows memory preflight failed. Run infra/scripts/check-release-memory.ps1 for details.');
    }
  }
  const runner = deployment({ sha, envFile: resolve(file), origin });
  await runner[mode]();
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
