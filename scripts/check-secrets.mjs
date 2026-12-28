// Finds credentials in commits with a pinned gitleaks release.
//   node scripts/check-secrets.mjs            branch history and uncommitted changes
//   node scripts/check-secrets.mjs --staged   only what is about to be committed
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const version = '8.30.1';
// From gitleaks_8.30.1_checksums.txt. Update these together with the version.
const archives = {
  'darwin-arm64': ['darwin_arm64.tar.gz', 'b40ab0ae55c505963e365f271a8d3846efbc170aa17f2607f13df610a9aeb6a5'],
  'darwin-x64': ['darwin_x64.tar.gz', 'dfe101a4db2255fc85120ac7f3d25e4342c3c20cf749f2c20a18081af1952709'],
  'linux-arm64': ['linux_arm64.tar.gz', 'e4a487ee7ccd7d3a7f7ec08657610aa3606637dab924210b3aee62570fb4b080'],
  'linux-x64': ['linux_x64.tar.gz', '551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb'],
  'win32-arm64': ['windows_arm64.zip', 'b95f5e4f5c425cedca7ee203d9afd29597e692c4924a12ed42f970537c72cc0f'],
  'win32-x64': ['windows_x64.zip', 'd29144deff3a68aa93ced33dddf84b7fdc26070add4aa0f4513094c8332afc4e'],
};
const config = fileURLToPath(new URL('../.gitleaks.toml', import.meta.url));

async function gitleaks() {
  const cache = join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'helix-webpage');
  const directory = join(cache, `gitleaks-${version}`);
  const binary = join(directory, process.platform === 'win32' ? 'gitleaks.exe' : 'gitleaks');
  if (existsSync(binary)) return binary;

  const archive = archives[`${process.platform}-${process.arch}`];
  if (!archive) throw new Error(`gitleaks has no pinned release for ${process.platform}-${process.arch}.`);
  const [suffix, checksum] = archive;
  const response = await fetch(
    `https://github.com/gitleaks/gitleaks/releases/download/v${version}/gitleaks_${version}_${suffix}`,
    { signal: AbortSignal.timeout(60_000) },
  );
  if (!response.ok) throw new Error(`Downloading gitleaks failed with HTTP ${response.status}.`);
  const data = Buffer.from(await response.arrayBuffer());
  if (createHash('sha256').update(data).digest('hex') !== checksum) {
    throw new Error('The gitleaks download does not match its pinned checksum.');
  }

  // Unpack beside the final folder, so parallel runs never see a partial binary.
  mkdirSync(cache, { recursive: true });
  const unpacked = mkdtempSync(join(cache, 'unpack-'));
  try {
    const file = `gitleaks_${suffix}`;
    writeFileSync(join(unpacked, file), data);
    const result = spawnSync('tar', ['-xf', file], { cwd: unpacked, encoding: 'utf8' });
    if (result.status !== 0) throw new Error(`Unpacking gitleaks failed. ${result.stderr ?? result.error}`);
    try { renameSync(unpacked, directory); } catch (error) { if (!existsSync(binary)) throw error; }
  } finally { rmSync(unpacked, { recursive: true, force: true }); }
  return binary;
}

function git(...args) {
  const result = spawnSync('git', args, { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`git ${args[0]} failed. ${result.stderr ?? result.error}`);
  return result.stdout.trim();
}

const root = git('rev-parse', '--show-toplevel');
const scans = [['the changes to commit', ['--staged']]];
if (!process.argv.includes('--staged')) {
  if (git('rev-parse', '--is-shallow-repository') === 'true') {
    throw new Error('This clone has only part of the history. Run "git fetch --unshallow" first.');
  }
  scans.push(['uncommitted changes', ['--pre-commit']], ['the branch history', ['--log-opts=--full-history -m HEAD']]);
}

const binary = await gitleaks();
let failed = false;
for (const [name, options] of scans) {
  const result = spawnSync(binary, ['git', root, ...options, '--config', config, '--redact=100', '--no-banner',
    '--no-color', '--log-level=error', '--report-format=json', '--report-path=-'], { encoding: 'utf8', maxBuffer: 2 ** 28 });
  if (result.status === 0) continue;
  failed = true;
  console.error(`Secret check failed for ${name}.`);
  let findings = [];
  try { findings = JSON.parse(result.stdout); } catch { console.error(result.stderr || result.error); }
  // CI logs are public, so leave out the value and the author.
  for (const { Description, File, StartLine, Commit } of findings) {
    console.error(`  ${File}:${StartLine}${Commit ? ` in ${Commit.slice(0, 9)}` : ''}  ${Description}`);
  }
}
if (failed) {
  console.error('Remove the value and load it from an untracked .env.local file. If it was ever committed, replace it at the provider too.');
  console.error('For a false positive, add a narrow exception to .gitleaks.toml.');
  process.exitCode = 1;
} else console.log('No secrets found.');
