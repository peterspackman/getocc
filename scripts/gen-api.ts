// Generates the C++ API model for the reference pages from an occ release.
//
//   bun scripts/gen-api.ts [tag]        default tag: v<occ version in package.json>
//
// Takes the headers at that tag from a local occ checkout (OCC_REPO, default ../occ) or,
// failing that, from GitHub; runs Doxygen (XML only) on them; and writes
// plugins/occ-api/data/occ-api.json. The site build only reads that file: it never runs Doxygen.

import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachBindings, scanBindings, type Scan } from '../plugins/occ-api/bindings';
import { extractApi } from '../plugins/occ-api/extract';
import { attachPySigs, parsePyi } from '../plugins/occ-api/pyi';
import { serializeModel } from '../plugins/occ-api/serialize';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const occVersion: string = pkg.dependencies['@peterspackman/occjs'].replace(/^[^\d]*/, '');
const tag = process.argv[2] ?? `v${occVersion}`;
const repo = resolve(root, process.env.OCC_REPO ?? '../occ');
const out = join(root, 'plugins/occ-api/data/occ-api.json');

function fail(message: string): never {
  console.error(`gen-api: ${message}`);
  process.exit(1);
}

if (spawnSync('doxygen', ['--version']).status !== 0) fail('doxygen not found on PATH (brew install doxygen)');

/** Download the occpy wheel for a version and extract _occpy.pyi. Every wheel has the same stub. */
function fetchPyi(version: string, dir: string): string {
  const meta = JSON.parse(execFileSync('curl', ['-fsSL', `https://pypi.org/pypi/occpy/${version}/json`], { encoding: 'utf8' }));
  const wheels = (meta.urls as { packagetype: string; url: string; size: number; filename: string }[]).filter((u) => u.packagetype === 'bdist_wheel');
  if (!wheels.length) fail(`no occpy ${version} wheel on PyPI (set OCC_PYI to a local _occpy.pyi)`);
  const wheel = wheels.sort((a, b) => a.size - b.size)[0];
  console.log(`python stub: ${wheel.filename} (${(wheel.size / 1e6).toFixed(0)} MB)`);
  const path = join(dir, 'occpy.whl');
  execFileSync('curl', ['-fsSL', '--retry', '3', '-o', path, wheel.url]);
  const out = join(dir, '_occpy.pyi');
  writeFileSync(out, execFileSync('unzip', ['-p', path, 'occpy/_occpy.pyi'], { maxBuffer: 1 << 26 }));
  return out;
}

const work = mkdtempSync(join(tmpdir(), 'occ-api-'));
try {
  const src = join(work, 'src');
  mkdirSync(src);
  if (existsSync(join(repo, '.git'))) {
    console.log(`headers: ${repo} @ ${tag}`);
    const archive = execFileSync('git', ['-C', repo, 'archive', tag, 'include', 'src/python', 'src/js', 'src/lua'], { maxBuffer: 1 << 30 });
    execFileSync('tar', ['-x', '-C', src], { input: archive });
  } else {
    const url = `https://codeload.github.com/peterspackman/occ/tar.gz/refs/tags/${tag}`;
    console.log(`headers: ${url}`);
    const tarball = join(work, 'occ.tar.gz');
    execFileSync('curl', ['-fsSL', '--retry', '3', '-o', tarball, url]);
    execFileSync('tar', ['-xzf', tarball, '-C', src, '--strip-components=1', '--include=*/include/*', '--include=*/src/python/*', '--include=*/src/js/*', '--include=*/src/lua/*']);
  }
  if (!existsSync(join(src, 'include/occ'))) fail(`no include/occ in ${tag}`);

  const xml = join(work, 'xml');
  writeFileSync(
    join(work, 'Doxyfile'),
    [
      `INPUT = ${src}/include`,
      `EXCLUDE = ${src}/include/occ/3rdparty`,
      `STRIP_FROM_PATH = ${src}`,
      `XML_OUTPUT = ${xml}`,
      'FILE_PATTERNS = *.h *.hpp',
      'RECURSIVE = YES',
      'EXTRACT_ALL = YES',
      'JAVADOC_AUTOBRIEF = YES',
      'CASE_SENSE_NAMES = YES',
      'GENERATE_XML = YES',
      'XML_PROGRAMLISTING = NO',
      'GENERATE_HTML = NO',
      'GENERATE_LATEX = NO',
      'HAVE_DOT = NO',
      'QUIET = YES',
      'WARNINGS = NO',
      'WARN_IF_UNDOCUMENTED = NO',
      'NUM_PROC_THREADS = 2',
    ].join('\n'),
  );
  let t = performance.now();
  const dox = spawnSync('doxygen', ['Doxyfile'], { cwd: work, encoding: 'utf8' });
  if (dox.status !== 0) fail(`doxygen failed:\n${dox.stderr}`);
  console.log(`doxygen: ${((performance.now() - t) / 1000).toFixed(1)} s`);

  t = performance.now();
  const model = extractApi(xml, tag.replace(/^v/, ''));
  const scans: Scan[] = [];
  for (const [dir, lang] of [['python', 'py'], ['js', 'js'], ['lua', 'lua']] as const) {
    const d = join(src, 'src', dir);
    if (!existsSync(d)) continue;
    for (const f of readdirSync(d).filter((f) => f.endsWith('.cpp')).sort()) {
      scans.push(scanBindings(readFileSync(join(d, f), 'utf8'), lang, f));
    }
  }
  const r = attachBindings(model, scans);
  console.log(`bindings: ${r.classes} classes, ${r.members} members, ${r.extras} extras; unresolved: ${r.unresolvedClasses.length} classes, ${r.unresolvedFunctions.length} functions`);
  if (process.env.VERBOSE) console.log({ classes: r.unresolvedClasses, functions: r.unresolvedFunctions });

  // Python signatures and docstrings: the stub nanobind ships in the occpy wheel.
  const pyi = process.env.OCC_PYI ?? fetchPyi(model.version, work);
  const py = attachPySigs(model, parsePyi(readFileSync(pyi, 'utf8')));
  console.log(`python stub: ${py.matched} signatures, ${py.missing} names not in the stub`);
  const text = serializeModel(model);
  mkdirSync(join(root, 'plugins/occ-api/data'), { recursive: true });
  writeFileSync(out, text);
  const pages = Object.keys(model.compounds).length;
  console.log(`extract: ${((performance.now() - t) / 1000).toFixed(1)} s, ${pages} pages, ${(text.length / 1e6).toFixed(2)} MB -> ${out}`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
