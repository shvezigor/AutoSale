import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { checkEdge, deployment, routeConfig } from './rollout.mjs';

test('only the exact upstreams are changed and interrupted routes are rejected', () => {
  const config = { apps: { http: { servers: { route: {
    handler: 'reverse_proxy', headers: { api: 'api:3001' },
    upstreams: [{ dial: 'api:3001' }, { dial: 'web:3000' }],
  } } } } };
  const names = { api: 'warm-api', web: 'warm-web' };
  const next = routeConfig(config, names);
  assert.equal(config.apps.http.servers.route.upstreams[0].dial, 'api:3001');
  assert.equal(next.apps.http.servers.route.headers.api, 'api:3001');
  assert.deepEqual(next.apps.http.servers.route.upstreams, [{ dial: 'warm-api:3001' }, { dial: 'warm-web:3000' }]);
  assert.throws(() => routeConfig(next, names), /Unexpected Caddy/);
});

test('edge failure reports just the Cloudflare code', async () => {
  const server = createServer((req, res) => res.writeHead(530).end('error code: 1033 do-not-log'));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    await assert.rejects(checkEdge('http://127.0.0.1:' + server.address().port),
      e => /530 .*Cloudflare 1033/.test(e.message) && !e.message.includes('do-not-log'));
  } finally { server.close(); }
});

// Standalone child so Docker CLI calls cannot pause the traffic generator.
const monitor = `
let total = 0, failed = 0, versions = new Set();
async function check() {
  for (const path of ['/login', '/health/live']) {
    try {
      const r = await fetch(process.argv[1] + path, {signal: AbortSignal.timeout(3000)});
      const text = await r.text();
      if (r.status !== 200 || !(path === '/login' ? text === '<html>ok</html>' : JSON.parse(text).status === 'ok')) failed++;
      versions.add(r.headers.get('x-test-release'));
    } catch { failed++; }
    total++;
  }
  if (total === 2) process.send('started');
  if (stop) process.send({total,failed,versions:[...versions]}, () => process.exit());
  else setTimeout(check, 80);
}
let stop = false;
process.on('message', () => stop = true);
check();
`;
const app = `
const http = require('node:http');
process.on('SIGTERM', () => process.exit());
setTimeout(() => http.createServer((req, res) => {
  res.setHeader('x-test-release', process.env.RELEASE);
  if(req.url === '/api/auth/session') res.writeHead(401);
  res.end(req.url === '/login' ? '<html>ok</html>' : JSON.stringify({status:'ok'}));
}).listen(Number(process.env.PORT)), 1400);
`;

test('live replacement and recovery under continuous requests', { skip: process.env.ROLLOUT_DOCKER_TEST !== '1' }, async () => {
  const live = execFileSync('docker', ['ps', '-q', '--filter', 'label=com.docker.compose.project=autosale'], {
    encoding: 'utf8', windowsHide: true,
  });
  assert.equal(live.trim().length, 0, 'Run the integration test on a separate Docker engine');
  const project = 'rolltest-' + randomUUID().slice(0, 8);
  const cwd = mkdtempSync(join(tmpdir(), project));
  const envFile = join(cwd, '.env');
  const sha = 'b'.repeat(40);
  const docker = (...args) => execFileSync('docker', args, {
    cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  }).trim();
  const dc = (...args) => docker('compose', '-p', project, '-f', 'compose.yaml', ...args);
  const services = {
    proxy: { image: 'caddy:2.10.2-alpine', ports: ['127.0.0.1::80'], networks: ['default', 'edge'],
      volumes: ['./Caddyfile:/etc/caddy/Caddyfile:ro'] },
  };
  for (const [s, port] of Object.entries({ api: 3001, web: 3000, worker: 3002, migrate: 0, database_roles: 0 })) {
    services[s] = {
      image: project + '-' + s + ':old',
      build: { context: '.', args: { VERSION: 'new' } },
      environment: {
        DATABASE_URL: 'postgresql://autosale_' + s + '@example.invalid/test',
        PORT: String(port), API_INTERNAL_URL: 'http://api:3001',
      },
      command: port ? ['node', '-e', app] : ['node', '-v'],
      ...(port && { healthcheck: { test: ['CMD', 'node', '-e',
        "fetch('http://127.0.0.1:" + port + "/health/live').catch(()=>process.exit(1))"],
        interval: '1s', timeout: '5s', retries: 15 } }),
    };
  }
  writeFileSync(envFile, '');
  writeFileSync(join(cwd, 'compose.yaml'), JSON.stringify({ services, networks: { default: { internal: true }, edge: {} } }));
  writeFileSync(join(cwd, 'Caddyfile'), `:80 {
    handle /health/* {
      reverse_proxy api:3001
    }
    handle {
      reverse_proxy web:3000
    }
  }
`);
  writeFileSync(join(cwd, 'Dockerfile'), 'FROM node:24-alpine\nARG VERSION=old\nENV RELEASE=$VERSION\n');
  const id = s => docker('inspect', project + '-' + s + '-1', '--format', '{{.Image}}');
  const options = { project, cwd, envFile, sha, drainMs: 500, waitMs: 60000,
    probe: 'process.exit(0)' };
  let child;
  try {
    docker('build', '-t', project + '-new', '--build-arg', 'VERSION=new',
      '--label', 'org.opencontainers.image.revision=' + sha, '.');
    for (const s of Object.keys(services).slice(1)) docker('tag', project + '-new', project + '-' + s + ':' + sha);
    docker('build', '-t', project + '-old', '.');
    for (const s of Object.keys(services).slice(1)) docker('tag', project + '-old', services[s].image);
    dc('up', '-d', '--no-build', '--wait', 'api', 'web', 'worker', 'proxy');
    const origin = 'http://' + dc('port', 'proxy', '80');
    options.origin = origin;
    await checkEdge(origin);
    assert.throws(() => deployment(options).prepare(), /Live services/);
    const before = id('api');
    const lock = docker('create', '--name', project + '-release-lock', 'node:24-alpine');
    await assert.rejects(deployment(options).rollout(), /Another rollout/);
    docker('rm', lock);
    child = spawn(process.execPath, ['-e', monitor, origin], { stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
    await new Promise(resolve => child.once('message', resolve));
    await assert.rejects(deployment({ ...options, probe: 'process.exit(1)' }).rollout(), /docker exec/);
    assert.equal(id('api'), before);
    let calls = 0;
    await assert.rejects(deployment({ ...options, edge: async url => {
      await checkEdge(url);
      // Fail while the bridge handles all traffic, after canonical replacement.
      if (++calls === 4) throw Error('simulated failure');
    } }).rollout(), /simulated failure/);
    for (const s of ['api','worker','web']) assert.equal(id(s), before);
    await deployment(options).rollout();
    for (const s of ['api','worker','web']) assert.notEqual(id(s), before);
    const result = await new Promise(resolve => { child.once('message', resolve); child.send('done'); });
    console.log(result);
    assert.equal(result.failed, 0);
    assert.ok(result.total > 100);
    assert.deepEqual(result.versions.sort(), ['new', 'old']);
    assert.equal(dc('ps', '-q').split('\n').length, 4);
  } finally {
    child?.kill();
    dc('down', '-v', '--remove-orphans');
    const lock = docker('ps', '-aq', '--filter', 'name=^/' + project + '-release-lock$');
    if (lock) docker('rm', '-v', lock);
    const tags = docker('image', 'ls', '--format', '{{.Repository}}:{{.Tag}}')
      .split('\n').filter(t => t.startsWith(project + '-'));
    for (const tag of tags) docker('image', 'rm', tag);
    rmSync(cwd, { recursive: true, force: true });
  }
});
