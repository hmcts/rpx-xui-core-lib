import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile, realpath, rm, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';

const suppliedPort = process.argv[2];
const port = Number(suppliedPort);
if (!/^\d{1,5}$/.test(suppliedPort ?? '') || !Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('Invalid port');
}

for (const file of ['test-results/editor/driver-junit.xml', 'test-results/editor/driver.json']) {
  await rm(file, { force: true });
}

// Build the JIT fixtures before serving so late imports cannot change the Vite dependency graph during a journey.
const child = spawn(process.execPath, ['node_modules/@angular/cli/bin/ng.js', 'build', 'editor-tests'], { stdio: 'inherit' });
/** @type {NodeJS.Signals[]} */
const signals = ['SIGINT', 'SIGTERM'];
const stopBuild = (signal) => child.kill(signal);
for (const signal of signals) process.on(signal, stopBuild);
try {
  const [code] = await once(child, 'exit');
  if (code !== 0 || child.killed) process.exitCode = code || 1;
} finally {
  for (const signal of signals) process.off(signal, stopBuild);
}

if (!process.exitCode) {
  const root = await realpath('dist/editor-tests/browser');
  const types = {
    '.css': 'text/css',
    '.cur': 'image/x-icon',
    '.gif': 'image/gif',
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.json': 'application/json',
    '.map': 'application/json',
    '.mjs': 'text/javascript',
    '.pdf': 'application/pdf',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.wasm': 'application/wasm',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2'
  };

  async function outputFile(pathname) {
    const path = resolve(root, `.${pathname === '/' ? '/index.html' : pathname}`);
    if (!path.startsWith(`${root}${sep}`)) return;
    const file = await realpath(path);
    if (file.startsWith(`${root}${sep}`) && (await stat(file)).isFile()) return file;
  }

  if (!await outputFile('/')) throw new Error('Missing Editor browser host index');

  const server = createServer(async (request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { allow: 'GET, HEAD' }).end();
      return;
    }
    try {
      const pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://127.0.0.1').pathname);
      const file = await outputFile(pathname);
      if (file) {
        const body = await readFile(file);
        response.writeHead(200, {
          'content-type': types[extname(file)] ?? 'application/octet-stream',
          'content-length': body.length
        }).end(request.method === 'HEAD' ? undefined : body);
        return;
      }
    } catch {
      // Missing or invalid paths must not fall back to the host index.
    }
    response.writeHead(404).end();
  });
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  console.log(`Editor browser host listening on http://127.0.0.1:${port}`);
}
