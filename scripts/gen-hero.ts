// Regenerate the homepage's 3D examples in static/hero/ from real occ runs.
//
//   OCC=/path/to/occ OCC_DATA_PATH=/path/to/occ/share bun scripts/gen-hero.ts
//
// Each example is a PLY mesh with per-vertex colours (and an .xyz for the atoms):
//   benzene_homo  HOMO lobes, coloured by the sign of the orbital
//   caffeine_esp  electron density surface (0.002 au), coloured by the ESP
//   urea_framework  energy framework: a rod per pair bound by more than 5 kJ/mol, cross-section ∝ |E_tot|
//   urea_water / urea_vacuum  Wulff shapes from occ cg
// occ computes every value; this script only meshes, colours and writes files.

import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync, copyFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const OCC = process.env.OCC ?? 'occ';
const THREADS = '--threads=2';
const BOHR = 0.529177210903;
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'static', 'hero');
const work = resolve(process.env.HERO_WORKDIR ?? join(root, 'node_modules', '.cache', 'hero'));
mkdirSync(out, { recursive: true });
mkdirSync(work, { recursive: true });

function occ(...args: string[]): string {
  return execFileSync(OCC, [...args, THREADS], { cwd: work, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

type RGB = [number, number, number];
type Mesh = { positions: number[]; colors: RGB[]; faces: number[][] };

function readAsciiPly(path: string): { positions: number[]; faces: number[][] } {
  const lines = readFileSync(path, 'utf8').split('\n');
  let nv = 0;
  let nf = 0;
  let i = 0;
  for (; i < lines.length; i++) {
    const l = lines[i].trim();
    if (l.startsWith('element vertex')) nv = Number(l.split(/\s+/)[2]);
    if (l.startsWith('element face')) nf = Number(l.split(/\s+/)[2]);
    if (l === 'end_header') break;
  }
  const positions: number[] = [];
  for (let v = 0; v < nv; v++) {
    const p = lines[i + 1 + v].trim().split(/\s+/).map(Number);
    positions.push(p[0], p[1], p[2]);
  }
  const faces: number[][] = [];
  for (let f = 0; f < nf; f++) {
    const p = lines[i + 1 + nv + f].trim().split(/\s+/).map(Number);
    faces.push(p.slice(1, 1 + p[0]));
  }
  return { positions, faces };
}

/** Evaluate an occ cube property at each vertex (positions in Å). */
function valuesAt(positions: number[], wfn: string, property: string, extra: string[] = []): number[] {
  const n = positions.length / 3;
  const pts = [String(n)];
  for (let v = 0; v < n; v++) {
    pts.push(`${positions[3 * v] / BOHR} ${positions[3 * v + 1] / BOHR} ${positions[3 * v + 2] / BOHR}`);
  }
  writeFileSync(join(work, 'pts.txt'), pts.join('\n') + '\n');
  occ('cube', wfn, property, ...extra, '--points', 'pts.txt', '-o', 'vals.txt');
  const lines = readFileSync(join(work, 'vals.txt'), 'utf8').trim().split('\n').slice(1);
  return lines.map((l) => Number(l.trim().split(/\s+/)[3]));
}

function writePly(path: string, mesh: Mesh): void {
  const nv = mesh.positions.length / 3;
  const header =
    'ply\nformat binary_little_endian 1.0\ncomment occ homepage example (scripts/gen-hero.ts)\n' +
    `element vertex ${nv}\nproperty float x\nproperty float y\nproperty float z\n` +
    'property uchar red\nproperty uchar green\nproperty uchar blue\n' +
    `element face ${mesh.faces.length}\nproperty list uchar int vertex_indices\nend_header\n`;
  const faceBytes = mesh.faces.reduce((s, f) => s + 1 + 4 * f.length, 0);
  const buf = Buffer.alloc(nv * 15 + faceBytes);
  let o = 0;
  for (let v = 0; v < nv; v++) {
    for (let k = 0; k < 3; k++) o = buf.writeFloatLE(mesh.positions[3 * v + k], o);
    for (let k = 0; k < 3; k++) o = buf.writeUInt8(mesh.colors[v][k], o);
  }
  for (const f of mesh.faces) {
    o = buf.writeUInt8(f.length, o);
    for (const idx of f) o = buf.writeInt32LE(idx, o);
  }
  writeFileSync(path, Buffer.concat([Buffer.from(header, 'ascii'), buf]));
}

const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
const mix = (a: RGB, b: RGB, t: number): RGB => a.map((x, k) => Math.round(x + (b[k] - x) * t)) as RGB;

// Turn a model so the default camera (looking down −z) sees it at an angle rather than
// face-on: rotate by ax about x, then by ay about y (radians).
function tilt(positions: number[], ax: number, ay: number): number[] {
  const [cx, sx, cy, sy] = [Math.cos(ax), Math.sin(ax), Math.cos(ay), Math.sin(ay)];
  const outp: number[] = [];
  for (let i = 0; i < positions.length; i += 3) {
    const [x, y0, z0] = [positions[i], positions[i + 1], positions[i + 2]];
    const y = cx * y0 - sx * z0;
    const z = sx * y0 + cx * z0;
    outp.push(cy * x + sy * z, y, -sy * x + cy * z);
  }
  return outp;
}

function tiltXyz(xyz: string, ax: number, ay: number): string {
  const lines = xyz.trim().split('\n');
  const body = lines.slice(2).map((l) => {
    const [el, ...r] = l.trim().split(/\s+/);
    const p = tilt(r.slice(0, 3).map(Number), ax, ay);
    return `${el} ${p.map((x) => x.toFixed(5)).join(' ')}`;
  });
  return [lines[0], lines[1], ...body].join('\n') + '\n';
}

// Red (negative) – white – blue (positive), clamped at ±range: the usual ESP map.
function diverging(value: number, range: number): RGB {
  const t = Math.max(-1, Math.min(1, value / range));
  const red = hex('#d4283f');
  const white = hex('#f4f5f8');
  const blue = hex('#2e7de9');
  return t < 0 ? mix(white, red, -t) : mix(white, blue, t);
}

function writeInput(name: string, text: string): void {
  writeFileSync(join(work, name), text);
}

// --- 1. Benzene HOMO -------------------------------------------------------
const BENZENE = `12
benzene
C        0.000000     1.396792     0.000000
C        1.209657     0.698396     0.000000
C        1.209657    -0.698396     0.000000
C        0.000000    -1.396792     0.000000
C       -1.209657    -0.698396     0.000000
C       -1.209657     0.698396     0.000000
H        0.000000     2.484212     0.000000
H        2.151390     1.242106     0.000000
H        2.151390    -1.242106     0.000000
H        0.000000    -2.484212     0.000000
H       -2.151390    -1.242106     0.000000
H       -2.151390     1.242106     0.000000
`;

function benzeneHomo(): void {
  writeInput('benzene.xyz', BENZENE);
  occ('scf', 'benzene.xyz', 'b3lyp', 'def2-svp', '--spherical');
  // The orbital surface is |ψ|² = 0.0025 (|ψ| = 0.05); the sign of ψ colours each lobe.
  occ('isosurface', 'benzene.xyz', '-w', 'benzene.owf.json', '--kind', 'mo', '--orbitals', 'homo',
    '--isovalue', '0.0025', '--separation', '0.06', '--ascii', '-o', 'benzene_homo.ply');
  const { positions, faces } = readAsciiPly(join(work, 'benzene_homo.ply'));
  const psi = valuesAt(positions, 'benzene.owf.json', 'mo', ['--orbital', 'homo']);
  // The site's own blue and red (--ifm-color-primary-light, --occ-red in custom.css)
  const colors = psi.map((v) => (v >= 0 ? hex('#4d8df0') : hex('#d4283f')));
  const [ax, ay] = [-0.75, 0.3];
  writePly(join(out, 'benzene_homo.ply'), { positions: tilt(positions, ax, ay), colors, faces });
  writeFileSync(join(out, 'benzene.xyz'), tiltXyz(BENZENE, ax, ay));
}

// --- 2. Caffeine density surface coloured by ESP --------------------------
function caffeineEsp(): void {
  const xyz = readFileSync(join(root, 'scripts', 'hero-inputs', 'caffeine.xyz'), 'utf8');
  writeInput('caffeine.xyz', xyz);
  occ('scf', 'caffeine.xyz', 'b3lyp', 'def2-svp', '--spherical');
  occ('isosurface', 'caffeine.xyz', '-w', 'caffeine.owf.json', '--kind', 'electron_density',
    '--isovalue', '0.002', '--separation', '0.2', '--ascii', '-o', 'caffeine_rho.ply');
  const { positions, faces } = readAsciiPly(join(work, 'caffeine_rho.ply'));
  const esp = valuesAt(positions, 'caffeine.owf.json', 'esp');
  const colors = esp.map((v) => diverging(v, 0.05));
  writePly(join(out, 'caffeine_esp.ply'), { positions, colors, faces });
  writeFileSync(join(out, 'caffeine.xyz'), xyz);
}

// --- 3. Urea energy framework ---------------------------------------------
type Vec = [number, number, number];
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: Vec, s: number): Vec => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: Vec) => Math.sqrt(dot(a, a));

function cylinder(mesh: Mesh, a: Vec, b: Vec, radius: number, color: RGB, segments = 16): void {
  const axis = sub(b, a);
  const len = norm(axis);
  const w = scale(axis, 1 / len);
  const ref: Vec = Math.abs(w[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u = scale(cross(w, ref), 1 / norm(cross(w, ref)));
  const v = cross(w, u);
  const base = mesh.positions.length / 3;
  for (const end of [a, b]) {
    for (let s = 0; s < segments; s++) {
      const t = (2 * Math.PI * s) / segments;
      const p = add(end, add(scale(u, radius * Math.cos(t)), scale(v, radius * Math.sin(t))));
      mesh.positions.push(...p);
      mesh.colors.push(color);
    }
  }
  for (let s = 0; s < segments; s++) {
    const s1 = (s + 1) % segments;
    mesh.faces.push([base + s, base + s1, base + segments + s1]);
    mesh.faces.push([base + s, base + segments + s1, base + segments + s]);
  }
  // end caps
  for (const [offset, c] of [[0, a], [segments, b]] as Array<[number, Vec]>) {
    const centre = mesh.positions.length / 3;
    mesh.positions.push(...c);
    mesh.colors.push(color);
    for (let s = 0; s < segments; s++) {
      const s1 = (s + 1) % segments;
      mesh.faces.push(offset === 0 ? [centre, base + s1, base + s] : [centre, base + offset + s, base + offset + s1]);
    }
  }
}

function ureaFramework(): void {
  copyFileSync(join(root, 'scripts', 'hero-inputs', 'urea.cif'), join(work, 'urea.cif'));
  occ('elat', 'urea.cif', '-m', 'ce-b3lyp', '--json', 'urea_framework.json');
  const result = JSON.parse(readFileSync(join(work, 'urea_framework.json'), 'utf8'));
  const cell = result.crystal['unit cell'];
  const ucAtoms = result.crystal['unit cell atoms'];
  // direct_matrix is written row-major with the lattice vectors as columns
  const lattice: Vec[] = cell.direct_matrix;
  if (!lattice) throw new Error(`no lattice in unit cell: ${Object.keys(cell)}`);
  // 'fractional positions' is 3 × N: rows x, y, z
  const fpos: number[][] = ucAtoms['fractional positions'];
  const numbers: number[] = ucAtoms['atomic numbers'];
  if (!fpos || !numbers) throw new Error(`unit cell atoms keys: ${Object.keys(ucAtoms)}`);
  const fracs: Vec[] = numbers.map((_, i) => [fpos[0][i], fpos[1][i], fpos[2][i]]);
  const toCart = (f: Vec): Vec => [0, 1, 2].map((r) => lattice[r][0] * f[0] + lattice[r][1] * f[1] + lattice[r][2] * f[2]) as Vec;

  type Mol = { atoms: Array<[number, Vec]> }; // [atomic number, cartesian]
  const molKey = (m: Array<number[]>) => m.map((x) => x.join(',')).sort().join(';');
  const mols = new Map<string, Mol>();
  const pairs: Array<{ a: string; b: string; e: number }> = [];
  const asMol = (offsets: number[][]): [string, Mol] => {
    const atoms = offsets.map(([idx, h, k, l]) => {
      const f = fracs[idx];
      return [numbers[idx], toCart([f[0] + h, f[1] + k, f[2] + l])] as [number, Vec];
    });
    return [molKey(offsets), { atoms }];
  };
  for (const molPairs of result.pairs) {
    for (const p of molPairs) {
      const [ka, ma] = asMol(p.uc_atom_offsets[0]);
      const [kb, mb] = asMol(p.uc_atom_offsets[1]);
      mols.set(ka, ma);
      mols.set(kb, mb);
      pairs.push({ a: ka, b: kb, e: p.energies.Total });
    }
  }
  const centroid = (m: Mol): Vec => scale(m.atoms.reduce((s, [, p]) => add(s, p), [0, 0, 0] as Vec), 1 / m.atoms.length);

  // Pair energies keyed by the centroid–centroid vector, so they can be stamped onto every
  // molecule in a 2×2×2 block of cells, wherever the same contact appears.
  const contacts = pairs
    .filter((p) => p.e < -5)
    .map((p) => ({ d: sub(centroid(mols.get(p.b)!), centroid(mols.get(p.a)!)), e: p.e }));

  const centres: Mol[] = [...mols.values()];
  const block: Mol[] = [];
  const seen = new Set<string>();
  const shifts = [-1, 0, 1, 2];
  for (const m of centres) {
    for (const i of shifts) for (const j of shifts) for (const k of shifts) {
      const t = toCart([i, j, k]);
      const moved: Mol = { atoms: m.atoms.map(([z, p]) => [z, add(p, t)] as [number, Vec]) };
      const c = centroid(moved);
      const key = c.map((x) => x.toFixed(2)).join(',');
      if (seen.has(key)) continue;
      // keep molecules whose centroid lies inside one cell, padded slightly
      const lo = toCart([-0.05, -0.05, -0.05]);
      const hi = toCart([2.05, 2.05, 2.05]);
      if (c.every((x, n) => x >= Math.min(lo[n], hi[n]) && x <= Math.max(lo[n], hi[n]))) {
        seen.add(key);
        block.push(moved);
      }
    }
  }

  const mesh: Mesh = { positions: [], colors: [], faces: [] };
  const emax = Math.max(...contacts.map((c) => -c.e));
  const drawn = new Set<string>();
  for (const m of block) {
    const ca = centroid(m);
    for (const n of block) {
      if (n === m) continue;
      const cb = centroid(n);
      const d = sub(cb, ca);
      const hit = contacts.find((c) => norm(sub(c.d, d)) < 0.05);
      if (!hit) continue;
      const key = [ca, cb].map((p) => p.map((x) => x.toFixed(2)).join(',')).sort().join('|');
      if (drawn.has(key)) continue;
      drawn.add(key);
      cylinder(mesh, ca, cb, 0.22 * Math.sqrt(-hit.e / emax), hex('#d9822b'));
    }
  }
  const [ax, ay] = [-1.15, 0.5];
  writePly(join(out, 'urea_framework.ply'), { ...mesh, positions: tilt(mesh.positions, ax, ay) });

  const symbols: Record<number, string> = { 1: 'H', 6: 'C', 7: 'N', 8: 'O' };
  const atoms = block.flatMap((m) => m.atoms);
  const xyz = [String(atoms.length), 'urea, 2×2×2 cells'].concat(
    atoms.map(([z, p]) => `${symbols[z]} ${p.map((x) => x.toFixed(5)).join(' ')}`),
  );
  writeFileSync(join(out, 'urea_framework.xyz'), tiltXyz(xyz.join('\n'), ax, ay));
  console.log(`framework: ${block.length} molecules, ${drawn.size} cylinders, strongest ${(-emax).toFixed(1)} kJ/mol`);
}

// --- 4. Urea Wulff shapes ---------------------------------------------------
function ureaShapes(): void {
  copyFileSync(join(root, 'scripts', 'hero-inputs', 'urea.cif'), join(work, 'urea.cif'));
  occ('cg', 'urea.cif', '-s', 'water', '--surface-d-min', '3');
  for (const f of ['urea_water.ply', 'urea_vacuum.ply']) copyFileSync(join(work, f), join(out, f));
}

const only = process.argv.slice(2);
const steps: Record<string, () => void> = { benzeneHomo, caffeineEsp, ureaFramework, ureaShapes };
for (const [name, step] of Object.entries(steps)) {
  if (only.length && !only.includes(name)) continue;
  console.log(`${name}...`);
  step();
}
if (!existsSync(out)) throw new Error('nothing written');
