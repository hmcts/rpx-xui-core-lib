import { createReadStream } from 'node:fs';
import { access, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';

const roots = {
  legacy: resolve(process.env.CORE_TRANSLATION_COMPARE_LEGACY_DIST ?? ''),
  core: resolve(process.env.CORE_TRANSLATION_COMPARE_CORE_DIST ?? '')
};
const port = Number(process.env.CORE_TRANSLATION_COMPARE_PORT || 4387);
const types = { '.css': 'text/css', '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.map': 'application/json' };

for (const [name, root] of Object.entries(roots)) {
  if (!process.env[`CORE_TRANSLATION_COMPARE_${name.toUpperCase()}_DIST`]) throw new Error(`Missing ${name} build directory`);
  await access(join(root, 'index.html'));
}

const server = createServer(async (request, response) => {
  const pathname = new URL(request.url ?? '/', `http://127.0.0.1:${port}`).pathname;
  if (pathname === '/__ready') {
    response.writeHead(200).end('ready');
    return;
  }
  const [, variant, ...segments] = pathname.split('/');
  const root = roots[variant];
  if (!root) {
    response.writeHead(404).end('Unknown translation implementation');
    return;
  }
  const relative = normalize(segments.join('/')).replace(/^([/\\]|\.\.(?:[/\\]|$))+/, '');
  let file = resolve(root, relative || 'index.html');
  if (file !== root && !file.startsWith(`${root}${sep}`)) {
    response.writeHead(400).end('Invalid path');
    return;
  }
  try {
    if (!(await stat(file)).isFile()) file = join(root, 'index.html');
  } catch {
    file = join(root, 'index.html');
  }
  response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(response);
});

server.listen(port, '127.0.0.1');
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
