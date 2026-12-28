// Turns on the repository's pre-commit hook. Never fails an install.
import { spawnSync } from 'node:child_process';

const git = (...args) => spawnSync('git', args, { encoding: 'utf8' });

if (!process.env.CI && !process.env.VERCEL && git('rev-parse', '--git-dir').status === 0) {
  const current = git('config', '--get', 'core.hooksPath').stdout?.trim();
  if (!current) git('config', 'core.hooksPath', '.githooks');
  else if (current !== '.githooks') {
    console.warn(`Git hooks already come from ${current}. Run "npm run check:secrets" there before each commit.`);
  }
}
