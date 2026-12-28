// Fast checks for work in progress: secrets, types, lint and tests affected since main.
// The full `npm run verify` and `npm run verify:ui` still decide whether to merge.
import { execFileSync, spawn } from 'node:child_process';

const base = process.argv[2] ?? 'origin/main';
let since;
try {
  since = execFileSync('git', ['merge-base', 'HEAD', base], { encoding: 'utf8' }).trim();
} catch {
  console.error(`Could not compare with ${base}. Run "git fetch origin", or pass another base branch.`);
  process.exit(1);
}

const staticChecks = [
  ['Secrets', 'npm', ['run', '--silent', 'check:secrets']],
  ['Lint', 'npm', ['run', '--silent', 'lint']],
  ['Types: app', 'npm', ['run', '--silent', 'typecheck']],
  ['Types: API', 'npm', ['run', '--silent', 'typecheck:api']],
  ['Types: API runtime', 'npm', ['run', '--silent', 'typecheck:api:runtime']],
  ['Types: browser tests', 'npm', ['run', '--silent', 'typecheck:ui']],
];

const affectedTests = ['Affected tests', 'npx', ['vitest', 'run', '--changed', since, '--maxWorkers=2',
  '--passWithNoTests', '--exclude', 'scripts/deployment-guards.test.mjs']];

function run([name, command, args]) {
  const started = Date.now();
  return new Promise(resolve => {
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', data => { output += data; });
    child.stderr.on('data', data => { output += data; });
    const finish = ok => {
      console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} (${((Date.now() - started) / 1000).toFixed(1)}s)`);
      resolve({ name, ok, output });
    };
    child.on('error', error => { output += error.message; finish(false); });
    child.on('close', code => finish(code === 0));
  });
}

// Two at a time keeps memory use reasonable on an 8 GB laptop.
const queue = [...staticChecks];
const results = [];
await Promise.all([0, 1].map(async () => {
  while (queue.length) results.push(await run(queue.shift()));
}));
// Database tests time out when they compete with the type checks, so they run last.
results.push(await run(affectedTests));

const failed = results.filter(result => !result.ok);
for (const { name, output } of failed) console.error(`\n--- ${name} ---\n${output.trim()}`);
process.exitCode = failed.length ? 1 : 0;
