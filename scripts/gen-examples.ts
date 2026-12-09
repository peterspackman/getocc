// Fetches occ's example scripts at a release, runs them with that release, and writes their
// code and output to docs/examples/_examples.json for the example pages.
//
//   bun scripts/gen-examples.ts [tag] [name ...]   default tag: v<occ version in package.json>
//
// Python runs against occpy==<version> from PyPI (via uv); Lua against the occ release binary
// from GitHub. Scripts run one at a time with two threads. Naming scripts reruns only those.
// The site build only reads the JSON.

import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const version: string = pkg.dependencies['@peterspackman/occjs'].replace(/^[^\d]*/, '');
const args = process.argv.slice(2);
const tag = args[0]?.startsWith('v') ? args.shift()! : `v${version}`;
const only = new Set(args);
const repo = resolve(root, process.env.OCC_REPO ?? '../occ');
const out = join(root, 'docs/examples/_examples.json');
const THREADS = 2;
const TIMEOUT_MS = 10 * 60 * 1000;

type Lang = 'py' | 'lua';
interface Run {
  code: string;
  output: string;
  ok: boolean;
  seconds: number;
}
type Examples = Record<string, Partial<Record<Lang, Run>>>;

function fail(message: string): never {
  console.error(`gen-examples: ${message}`);
  process.exit(1);
}

const work = mkdtempSync(join(tmpdir(), 'occ-examples-'));
try {
  // Scripts, and the inputs they read (examples/scf/water.xyz, tests/data/compack), from the tag
  if (existsSync(join(repo, '.git'))) {
    const archive = execFileSync('git', ['-C', repo, 'archive', tag, 'examples', 'tests/data/compack'], { maxBuffer: 1 << 30 });
    execFileSync('tar', ['-x', '-C', work], { input: archive });
  } else {
    const tarball = join(work, 'occ.tar.gz');
    execFileSync('curl', ['-fsSL', '--retry', '3', '-o', tarball, `https://codeload.github.com/peterspackman/occ/tar.gz/refs/tags/${tag}`]);
    execFileSync('tar', ['-xzf', tarball, '-C', work, '--strip-components=1', '--include=*/examples/*', '--include=*/tests/data/compack/*']);
  }

  // The occ release binary, for Lua
  const platform = process.platform === 'darwin' ? `macos-${process.arch === 'arm64' ? 'arm64' : 'x86_64'}` : 'linux-x86_64';
  const asset = `occ-${tag.slice(1)}-${platform}.tar.xz`;
  console.log(`lua: ${asset}`);
  execFileSync('curl', ['-fsSL', '--retry', '3', '-o', join(work, asset), `https://github.com/peterspackman/occ/releases/download/${tag}/${asset}`]);
  execFileSync('tar', ['-xJf', join(work, asset), '-C', work]);
  const release = join(work, asset.replace(/\.tar\.xz$/, ''));
  const occ = join(release, 'bin/occ');
  if (!existsSync(occ)) fail(`no bin/occ in ${asset}`);

  const env = {
    ...process.env,
    OCC_DATA_PATH: join(release, 'share/occ'),
    OMP_NUM_THREADS: String(THREADS),
    PYTHONHASHSEED: '0',
  };

  const examples: Examples = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : {};
  const scripts: [string, Lang, string][] = [];
  for (const [dir, lang, ext] of [['python', 'py', '.py'], ['lua', 'lua', '.lua']] as const) {
    for (const f of readdirSync(join(work, 'examples', dir)).filter((f) => f.endsWith(ext)).sort()) {
      const name = f.slice(0, -ext.length);
      if (!only.size || only.has(name)) scripts.push([name, lang, `examples/${dir}/${f}`]);
    }
  }

  for (const [name, lang, path] of scripts) {
    const code = readFileSync(join(work, path), 'utf8');
    // Run a copy that uses two threads; the page shows the script as written.
    const runPath = `${path}.run${lang === 'py' ? '.py' : '.lua'}`;
    writeFileSync(join(work, runPath), code.replace(/set_num_threads\(\s*\d+\s*\)/g, `set_num_threads(${THREADS})`));
    const cmd =
      lang === 'py'
        ? ['uv', ['run', '--quiet', '--no-project', '--with', `occpy==${tag.slice(1)}`, 'python', '-I', runPath]]
        : [occ, ['lua', runPath, '--verbosity=warn']];
    const t = performance.now();
    const r = spawnSync(cmd[0] as string, cmd[1] as string[], { cwd: work, env, encoding: 'utf8', timeout: TIMEOUT_MS, maxBuffer: 1 << 26 });
    const seconds = (performance.now() - t) / 1000;
    const ok = r.status === 0;
    const output = (r.stdout ?? '').replace(/[ \t]+$/gm, '').replace(/\s+$/, '') + (ok ? '' : `\n${(r.stderr ?? '').trim().split('\n').slice(-15).join('\n')}`);
    examples[name] = { ...examples[name], [lang]: { code: code.replace(/\s+$/, ''), output, ok, seconds: Math.round(seconds * 10) / 10 } };
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${lang.padEnd(3)} ${name.padEnd(24)} ${seconds.toFixed(1)} s`);
    // Save as we go: a long run that is interrupted keeps what finished.
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, JSON.stringify(sortKeys(examples), null, 1) + '\n');
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}

function sortKeys(e: Examples): Examples {
  return Object.fromEntries(Object.keys(e).sort().map((k) => [k, e[k]]));
}
