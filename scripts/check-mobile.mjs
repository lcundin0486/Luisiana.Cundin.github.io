#!/usr/bin/env node
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const chrome = process.env.CHROME_PATH || 'google-chrome';
const pages = (await readdir(root)).filter(name => name.endsWith('.html')).sort();
for (const directory of ['papers', 'Experiment']) {
  for (const name of (await readdir(join(root, directory))).sort()) {
    if (name.endsWith('.html')) pages.push(`${directory}/${name}`);
  }
}

const harness = `<!doctype html><meta charset="utf-8"><title>Mobile layout checks</title>
<p id="output">RUNNING</p>
<script>
(async () => {
  const errors = [];
  for (const path of ${JSON.stringify(pages)}) {
    const frame = document.createElement('iframe');
    frame.style.cssText = 'width:390px;height:844px;border:0;position:absolute;left:-2000px';
    document.body.append(frame);
    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('page timed out')), 8000);
        frame.onload = () => { clearTimeout(timer); resolve(); };
        frame.src = '/' + path;
      });
      const doc = frame.contentDocument;
      if (!doc.querySelector('h1')) errors.push(path + ': missing heading');
      const theme = doc.querySelector('link[href*="portfolio-theme.css"]');
      if (!theme || !theme.sheet) errors.push(path + ': shared theme not loaded');
      if (doc.documentElement.scrollWidth > 390) {
        errors.push(path + ': page overflows mobile viewport (' + doc.documentElement.scrollWidth + 'px)');
      }
    } catch (error) {
      errors.push(path + ': ' + error.message);
    } finally {
      frame.remove();
    }
  }
  document.getElementById('output').textContent =
    errors.length ? 'FAIL: ' + errors.join(' | ') : 'PASS: checked ${pages.length} pages';
})();
</script>`;

const mime = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.svg': 'image/svg+xml',
};

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://127.0.0.1');
    if (url.pathname === '/__mobile_check') {
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(harness);
      return;
    }
    const path = resolve(root, '.' + decodeURIComponent(url.pathname));
    const rel = relative(root, path);
    if (rel === '..' || rel.startsWith('..' + sep)) {
      response.writeHead(403).end('Forbidden');
      return;
    }
    const data = await readFile(path);
    response.writeHead(200, { 'content-type': mime[extname(path)] || 'application/octet-stream' }).end(data);
  } catch (error) {
    response.writeHead(error.code === 'ENOENT' ? 404 : 500).end(error.message);
  }
});

const profile = await mkdtemp(join(tmpdir(), 'portfolio-mobile-check-'));
try {
  await new Promise((resolveListen, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolveListen);
  });
  const { stdout } = await promisify(execFile)(chrome, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
    '--disable-background-networking', '--no-first-run', '--no-default-browser-check',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    `--user-data-dir=${profile}`, '--virtual-time-budget=60000', '--dump-dom',
    `http://127.0.0.1:${server.address().port}/__mobile_check`,
  ], { timeout: 90000, maxBuffer: 1024 * 1024 });
  const result = stdout.match(/<p id="output">([^<]+)<\/p>/)?.[1];
  if (!result?.startsWith('PASS:')) throw new Error(result || 'Browser check did not finish');
  console.log(result);
} finally {
  await new Promise(resolveClose => server.close(resolveClose));
  await rm(profile, { recursive: true, force: true });
}
