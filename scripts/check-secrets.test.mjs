import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const script = fileURLToPath(new URL('./check-secrets.mjs', import.meta.url));
// Assembled here so this file never contains a string that looks like a credential.
const random = 'q7Rk2ZpX9vLm4TsW8nYc3HdJ6bFg5QaEu1KtVoPi';
const password = random.slice(0, 16);
const samples = {
  'a Neon password': `npg_${password}`,
  'a database URL': `postgresql://owner:${password}@db.example.com/app`,
  'a Resend key': `re_${random.slice(0, 8)}_${random.slice(8, 32)}`,
  'a Google client secret': `GOCSPX-${random.slice(0, 28)}`,
  'a GitHub token': `ghp_${random.slice(0, 36)}`,
  'a private key': `-----BEGIN PRIVATE KEY-----\n${random.repeat(4)}\n-----END PRIVATE KEY-----`,
};

let root;
// Hook variables from an outer commit must not redirect these commands to the real repository.
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')));
const run = (command, args) => spawnSync(command, args, { cwd: root, env, encoding: 'utf8' });
const git = (...args) => {
  const result = run('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false',
    '-c', 'core.hooksPath=/dev/null', ...args]);
  expect(result.status, result.stderr).toBe(0);
};
const check = (...args) => run(process.execPath, [script, ...args]);
const write = (name, content) => { writeFileSync(join(root, name), content); git('add', '.'); };

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'helix-secret-check-'));
  git('init', '--quiet');
  write('readme.txt', 'hello\n');
  git('commit', '--quiet', '-m', 'start');
}, 60_000);
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('secret check', () => {
  it.each(Object.entries(samples))('stops a commit with %s and hides the value', (_name, value) => {
    write('config.txt', `${value}\n`);
    const result = check('--staged');
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('config.txt');
    expect(result.stdout + result.stderr).not.toContain(random.slice(0, 8));
  }, 90_000);

  it('finds a secret that a later commit removed', () => {
    write('config.txt', `${samples['a Neon password']}\n`);
    git('commit', '--quiet', '-m', 'add');
    write('config.txt', 'removed\n');
    git('commit', '--quiet', '-m', 'remove');
    expect(check('--staged').status).toBe(0);
    const result = check();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('the branch history');
  }, 90_000);

  it('accepts local databases and placeholders', () => {
    write('setup.md', 'postgresql://postgres:local-only-pass@127.0.0.1:5432/postgres\npostgresql://user:<your-password>@host/db\nDATABASE_URL=\n');
    const result = check('--staged');
    expect(result.status, result.stderr).toBe(0);
  }, 90_000);
});
