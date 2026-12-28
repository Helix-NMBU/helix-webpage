// Opens one member-platform screen in a private local server and browser, runs
// optional steps, and saves evidence. See .claude/skills/verify/SKILL.md.
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { createServer as createSocket } from 'node:net';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { chromium, expect } from '@playwright/test';
import { createServer } from 'vite';

const USAGE = `Usage: npm run verify:screen -- --path /finance/purchases [options]

  --role   tester (default, every feature), member (restricted) or admin (plain local account)
  --steps  module that default-exports async ({ page, shot, expect, open }) => {}
  --name   evidence folder in test-results/verify (default: taken from the path)
  --lang   en (default) or nb
  --size   viewport, for example 390x844 (default: 1440x900)`;

const ROLES = {
  tester: { memberRole: 'platform_tester', testData: 'full' },
  member: { memberRole: 'project_member' },
  admin: { memberRole: 'default' },
};

function options() {
  const { values } = parseArgs({ options: {
    path: { type: 'string' }, role: { type: 'string', default: 'tester' }, steps: { type: 'string' },
    name: { type: 'string' }, lang: { type: 'string', default: 'en' }, size: { type: 'string', default: '1440x900' },
  } });
  const size = /^(\d{3,4})x(\d{3,4})$/.exec(values.size);
  if (!values.path?.startsWith('/') || values.path.startsWith('//')) throw new Error('--path must start with one /.');
  if (!Object.hasOwn(ROLES, values.role)) throw new Error(`--role must be one of ${Object.keys(ROLES).join(', ')}.`);
  if (!['en', 'nb'].includes(values.lang)) throw new Error('--lang must be en or nb.');
  if (!size) throw new Error('--size must look like 1440x900.');
  const name = values.name ?? `${values.role}${values.path.split('?')[0]}`.replace(/[^a-z0-9]+/gi, '-').replace(/-$/, '');
  if (!/^[a-z0-9][a-z0-9-]*$/i.test(name)) throw new Error('--name may only use letters, numbers and hyphens.');
  return { ...values, name, viewport: { width: Number(size[1]), height: Number(size[2]) } };
}

function freePort() {
  return new Promise((resolve, reject) => {
    const socket = createSocket();
    socket.once('error', reject);
    socket.listen(0, '127.0.0.1', () => {
      const { port } = socket.address();
      socket.close(() => resolve(port));
    });
  });
}

let config;
try {
  config = options();
} catch (error) {
  console.error(`${error.message}\n\n${USAGE}`);
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const folder = path.join(root, 'test-results', 'verify', config.name);
const problems = [];
const consoleErrors = [];
const screenshots = [];
let server;
let cache;
let browser;
let page;
let origin;
let redirectedTo = null;

async function shot(label) {
  const file = path.join(folder, `${String(screenshots.length + 1).padStart(2, '0')}-${label.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`);
  await page.screenshot({ path: file });
  screenshots.push(file);
}

async function open(target, role = config.role) {
  const url = new URL(target, origin);
  for (const [key, value] of Object.entries(ROLES[role])) {
    if (!url.searchParams.has(key)) url.searchParams.set(key, value);
  }
  await page.goto(url.href);
  await expect(page.locator('main, h1').first()).toBeVisible({ timeout: 60_000 });
  // Wait for loading placeholders, without failing on screens that keep one.
  await expect(page.locator('[aria-busy="true"], [data-slot="skeleton"]')).toHaveCount(0, { timeout: 10_000 }).catch(() => {});
}

try {
  await rm(folder, { recursive: true, force: true });
  await mkdir(folder, { recursive: true });
  const port = await freePort();
  origin = `http://127.0.0.1:${port}`;
  // A private cache keeps this run from disturbing a dev server in the same checkout.
  cache = path.join(root, 'node_modules', `.vite-screen-${port}`);
  process.env.HELIX_VITE_CACHE = cache;
  server = await createServer({
    root, mode: 'member-local', logLevel: 'error', server: { host: '127.0.0.1', port, strictPort: true },
  });
  await server.listen();
  browser = await chromium.launch();
  const context = await browser.newContext({ baseURL: origin, viewport: config.viewport, reducedMotion: 'reduce', serviceWorkers: 'block' });
  await context.addInitScript(lang => localStorage.setItem('helix-member-language-v1:alex@example.invalid', lang), config.lang);
  // Local credentials may exist in .env. Never let a check reach a live service.
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/api/auth/get-session') return route.fulfill({ json: null });
    if (url.pathname.startsWith('/api/')) return route.abort();
    return route.continue();
  });
  page = await context.newPage();
  page.on('pageerror', error => problems.push(`Page error: ${error.message}`));
  page.on('console', message => {
    if (message.type() === 'error' && !message.text().includes('net::ERR_FAILED')) consoleErrors.push(message.text());
  });

  await open(config.path);
  await shot('start');
  const landed = new URL(page.url()).pathname;
  if (landed !== new URL(config.path, origin).pathname) redirectedTo = landed;
  if (config.steps) {
    const steps = await import(pathToFileURL(path.resolve(config.steps)).href);
    if (typeof steps.default !== 'function') throw new Error('The steps module must default-export a function.');
    await steps.default({ page, shot, expect, open });
    await shot('end');
  }
} catch (error) {
  problems.push(error.stack ?? String(error));
  if (page) await shot('failure').catch(() => {});
} finally {
  const finalUrl = page?.url() ?? null;
  const outline = page ? await page.locator('body').ariaSnapshot().catch(() => '') : '';
  await browser?.close();
  await server?.close();
  if (cache) await rm(cache, { recursive: true, force: true });
  const result = { ok: problems.length === 0, path: config.path, role: config.role, redirectedTo, finalUrl, screenshots, problems, consoleErrors };
  await writeFile(path.join(folder, 'result.json'), `${JSON.stringify(result, null, 2)}\n`);
  await writeFile(path.join(folder, 'outline.yml'), outline);
  console.log(`${result.ok ? 'PASS' : 'FAIL'}  ${config.role} ${config.path}\nEnded at ${finalUrl}\nEvidence: ${folder}`);
  if (redirectedTo) console.log(`Redirected: ${config.path} opened ${redirectedTo}. Expected for a denied role; otherwise check the path.`);
  for (const file of screenshots) console.log(`  ${file}`);
  for (const text of consoleErrors) console.log(`Console error: ${text}`);
  for (const text of problems) console.error(text);
  process.exitCode = result.ok ? 0 : 1;
}
