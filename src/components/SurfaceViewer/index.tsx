import React, { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import BrowserOnly from '@docusaurus/BrowserOnly';
import MolView from '../MolView';
import { vfsManager } from '../InteractiveCommand/vfsManager';
import { coloredPly, parsePly, type PlyMesh } from '@site/src/lib/chem/ply';
import styles from './styles.module.css';

// Shows a PLY surface written by `occ isosurface` in a live block above, coloured by any
// of the per-vertex properties occ wrote into it. Reads straight from the live blocks'
// shared file system, so it updates when the command is rerun.

interface SurfaceViewerProps {
  /** PLY path in the live blocks' file system, e.g. "surface.ply" */
  file: string;
  /** Optional xyz path in the same file system, or inline xyz text, drawn inside the surface */
  xyz?: string;
  /** Property to colour by first; "none" for a plain surface */
  property?: string;
  /** Limit the menu to these properties (default: everything in the file) */
  properties?: string[];
  height?: number;
  /** Euler angles (radians, XYZ) applied to the surface and the atoms, for a better first view */
  tilt?: [number, number, number];
  /** For direction plots (occ elastic), where each vertex's distance from the origin is the
   *  value: offer that distance as a property, with this label and unit. */
  radial?: { label: string; unit?: string };
}

type RGB = [number, number, number];
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
const mix = (a: RGB, b: RGB, t: number): RGB => a.map((x, k) => x + (b[k] - x) * t) as RGB;

// The site's own red and blue either side of a near-white zero.
const RED = hex('#d4283f');
const WHITE = hex('#f4f5f8');
const BLUE = hex('#2e7de9');
// viridis, for properties with no natural zero
const RAMP = ['#440154', '#3b528b', '#21918c', '#5ec962', '#fde725'].map(hex);
const CATEGORICAL = ['#2e7de9', '#d4283f', '#587539', '#b15c00', '#7c4dbd', '#0f8b8d', '#c2489b', '#8c6c3e'].map(hex);

type Scheme = 'diverging' | 'ramp' | 'categorical';

interface PropertyInfo {
  label: string;
  scheme: Scheme;
  /** Fixed range; otherwise the data's own */
  range?: [number, number];
  unit?: string;
  note?: string;
}

const INFO: Record<string, PropertyInfo> = {
  dnorm: { label: 'd_norm', scheme: 'diverging', note: 'red: contacts shorter than the vdW sum' },
  di: { label: 'd_i', scheme: 'ramp', unit: 'Å' },
  de: { label: 'd_e', scheme: 'ramp', unit: 'Å' },
  di_norm: { label: 'd_i normalised', scheme: 'diverging' },
  de_norm: { label: 'd_e normalised', scheme: 'diverging' },
  shape_index: { label: 'shape index', scheme: 'ramp', range: [-1, 1] },
  curvedness: { label: 'curvedness', scheme: 'ramp', range: [-4, 0.4] },
  gaussian_curvature: { label: 'Gaussian curvature', scheme: 'diverging' },
  mean_curvature: { label: 'mean curvature', scheme: 'diverging' },
  k1: { label: 'k₁', scheme: 'diverging' },
  k2: { label: 'k₂', scheme: 'diverging' },
  eeq_esp: { label: 'ESP (EEQ charges)', scheme: 'diverging', unit: 'au', note: 'red negative, blue positive' },
  esp: { label: 'ESP', scheme: 'diverging', unit: 'au', note: 'red negative, blue positive' },
  fragment_patch: { label: 'fragment patch', scheme: 'categorical', note: 'one colour per neighbouring molecule' },
  electron_density: { label: 'electron density', scheme: 'ramp', unit: 'au' },
  promolecule_density: { label: 'promolecule density', scheme: 'ramp', unit: 'au' },
  deformation_density: { label: 'deformation density', scheme: 'diverging', unit: 'au' },
  spin_density: { label: 'spin density', scheme: 'diverging', unit: 'au' },
  orbital_density: { label: 'orbital density', scheme: 'ramp', unit: 'au' },
};

const HIDDEN = new Set(['nx', 'ny', 'nz', 'red', 'green', 'blue', 'alpha']);
const shown = (name: string) => !HIDDEN.has(name) && !name.endsWith('_idx');

function colour(values: Float32Array, info: PropertyInfo): { colors: Uint8Array; lo: number; hi: number } {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of values) {
    if (Number.isFinite(v)) {
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
  }
  if (info.range) [lo, hi] = info.range;
  const colors = new Uint8Array(values.length * 3);
  values.forEach((v, i) => {
    let c: RGB;
    if (info.scheme === 'categorical') {
      c = CATEGORICAL[Math.abs(Math.round(v)) % CATEGORICAL.length];
    } else if (info.scheme === 'diverging') {
      // white at zero, each side scaled to its own extreme (as CrystalExplorer does for d_norm)
      c = v < 0 ? mix(WHITE, RED, lo < 0 ? Math.min(1, v / lo) : 0) : mix(WHITE, BLUE, hi > 0 ? Math.min(1, v / hi) : 0);
    } else {
      const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo || 1))) * (RAMP.length - 1);
      const k = Math.min(RAMP.length - 2, Math.floor(t));
      c = mix(RAMP[k], RAMP[k + 1], t - k);
    }
    colors.set(c.map(Math.round), 3 * i);
  });
  return { colors, lo, hi };
}

function legendGradient(info: PropertyInfo, lo: number, hi: number): string {
  const css = (c: RGB) => `rgb(${c.map(Math.round).join(',')})`;
  if (info.scheme === 'diverging') {
    const zero = lo < 0 && hi > 0 ? (100 * -lo) / (hi - lo) : lo >= 0 ? 0 : 100;
    return `linear-gradient(to right, ${css(RED)} 0%, ${css(WHITE)} ${zero}%, ${css(BLUE)} 100%)`;
  }
  return `linear-gradient(to right, ${RAMP.map(css).join(', ')})`;
}

const fmt = (x: number) => (Math.abs(x) >= 100 || (Math.abs(x) < 0.01 && x !== 0) ? x.toExponential(1) : x.toFixed(Math.abs(x) < 1 ? 3 : 2));

/** Rotate xyz coordinates the same way three rotates a mesh with `rotation` set. */
function tiltXyz(text: string, tilt: [number, number, number]): string {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...tilt));
  const lines = text.trim().split('\n');
  const n = Number(lines[0]);
  const atoms = lines.slice(2, 2 + n).map((l) => {
    const [el, x, y, z] = l.trim().split(/\s+/);
    const v = new THREE.Vector3(Number(x), Number(y), Number(z)).applyQuaternion(q);
    return `${el} ${v.x.toFixed(6)} ${v.y.toFixed(6)} ${v.z.toFixed(6)}`;
  });
  return [lines[0], lines[1] ?? '', ...atoms].join('\n');
}

function SurfaceViewerContent({ file, xyz, property, properties, height = 420, tilt, radial }: SurfaceViewerProps): React.ReactElement {
  const [vfsVersion, setVfsVersion] = useState(0);
  useEffect(() => vfsManager.subscribe(() => setVfsVersion((v) => v + 1)), []);

  const path = (p: string) => (p.startsWith('/') ? p : '/' + p);
  const files = useMemo(() => vfsManager.getFiles(), [vfsVersion]);
  const plyBytes: Uint8Array | undefined = files[path(file)];
  const xyzText = useMemo(() => {
    if (!xyz) return undefined;
    if (xyz.includes('\n')) return xyz;
    const b: Uint8Array | undefined = files[path(xyz)];
    const text = b ? new TextDecoder().decode(b) : undefined;
    return text && tilt ? tiltXyz(text, tilt) : text;
  }, [xyz, files, tilt]);

  const [mesh, setMesh] = useState<PlyMesh | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!plyBytes) {
      setMesh(null);
      return;
    }
    try {
      const parsed = parsePly(plyBytes);
      if (radial) {
        const r = new Float32Array(parsed.positions.length / 3);
        r.forEach((_, i) => (r[i] = Math.hypot(parsed.positions[3 * i], parsed.positions[3 * i + 1], parsed.positions[3 * i + 2])));
        parsed.properties.radius = r;
      }
      setMesh(parsed);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [plyBytes, radial?.label]);

  const options = useMemo(
    () => (mesh ? Object.keys(mesh.properties).filter(shown).filter((p) => !properties || properties.includes(p)) : []),
    [mesh, properties],
  );
  const [selected, setSelected] = useState(property ?? 'none');
  const active = selected !== 'none' && mesh?.properties[selected] ? selected : 'none';
  const info: PropertyInfo =
    active === 'radius' && radial ? { label: radial.label, unit: radial.unit, scheme: 'ramp' } : INFO[active] ?? { label: active, scheme: 'ramp' };

  const coloured = useMemo(() => {
    if (!mesh) return null;
    if (active === 'none') return { ply: coloredPly(mesh.positions, mesh.indices, new Uint8Array(mesh.positions.length).fill(0)), lo: 0, hi: 0, plain: true };
    const { colors, lo, hi } = colour(mesh.properties[active], info);
    return { ply: coloredPly(mesh.positions, mesh.indices, colors), lo, hi, plain: false };
  }, [mesh, active, info]);

  const meshes = useMemo(
    () =>
      coloured
        ? [
            coloured.plain
              ? { ply: coloured.ply, color: '#7aa6ff', forceColor: true, opacity: 0.9, rotation: tilt }
              : { ply: coloured.ply, opacity: xyzText ? 0.9 : 1, rotation: tilt },
          ]
        : [],
    [coloured, xyzText, tilt],
  );

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <span className={styles.file}>{file}</span>
        {mesh ? (
          <label className={styles.picker}>
            Colour by{' '}
            <select value={active} onChange={(e) => setSelected(e.target.value)}>
              <option value="none">nothing</option>
              {options.map((p) => (
                <option key={p} value={p}>
                  {p === 'radius' && radial ? radial.label : INFO[p]?.label ?? p}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
      <div className={styles.stage} style={{ height }}>
        {coloured ? (
          <MolView xyz={xyzText} surfaceMeshes={meshes} width="100%" height="100%" chrome={false} fitPadding={1.15} />
        ) : (
          <div className={styles.placeholder}>{error ?? `Run the command above to make ${file}.`}</div>
        )}
      </div>
      {coloured && !coloured.plain ? (
        <div className={styles.legend}>
          <span className={styles.value}>{fmt(coloured.lo)}</span>
          {info.scheme === 'categorical' ? (
            <span className={styles.swatches}>
              {CATEGORICAL.map((c, i) => (
                <span key={i} style={{ background: `rgb(${c.join(',')})` }} />
              ))}
            </span>
          ) : (
            <span className={styles.bar} style={{ background: legendGradient(info, coloured.lo, coloured.hi) }} />
          )}
          <span className={styles.value}>
            {fmt(coloured.hi)}
            {info.unit ? ` ${info.unit}` : ''}
          </span>
          {info.note ? <span className={styles.note}>{info.note}</span> : null}
        </div>
      ) : null}
    </div>
  );
}

export default function SurfaceViewer(props: SurfaceViewerProps): React.ReactElement {
  return (
    <BrowserOnly fallback={<div className={styles.container} style={{ height: (props.height ?? 420) + 40 }} />}>
      {() => <SurfaceViewerContent {...props} />}
    </BrowserOnly>
  );
}
