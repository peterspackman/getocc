import * as THREE from "three";

export type ColorMode = "uniform" | "energy" | "neighbor";

const NEIGHBOR_PALETTE: ReadonlyArray<[number, number, number]> = [
  [0.89, 0.10, 0.11],
  [0.22, 0.49, 0.72],
  [0.30, 0.69, 0.29],
  [0.60, 0.31, 0.64],
  [1.00, 0.50, 0.00],
  [1.00, 1.00, 0.20],
  [0.65, 0.34, 0.16],
  [0.97, 0.51, 0.75],
  [0.50, 0.50, 0.50],
  [0.09, 0.75, 0.81],
];

/** Reversed viridis: blue at low t, yellow at high t. t in [0,1]. */
function viridis(t: number): [number, number, number] {
  const u = 1 - t;
  if (u < 0.25) {
    const s = u / 0.25;
    return [
      0.993 * (1 - s) + 0.478 * s,
      0.906 * (1 - s) + 0.647 * s,
      0.144 * (1 - s) + 0.408 * s,
    ];
  }
  if (u < 0.5) {
    const s = (u - 0.25) / 0.25;
    return [
      0.478 * (1 - s) + 0.164 * s,
      0.647 * (1 - s) + 0.384 * s,
      0.408 * (1 - s) + 0.553 * s,
    ];
  }
  if (u < 0.75) {
    const s = (u - 0.5) / 0.25;
    return [
      0.164 * (1 - s) + 0.282 * s,
      0.384 * (1 - s) + 0.141 * s,
      0.553 * (1 - s) + 0.471 * s,
    ];
  }
  const s = (u - 0.75) / 0.25;
  return [
    0.282 * (1 - s) + 0.267 * s,
    0.141 * (1 - s) + 0.005 * s,
    0.471 * (1 - s) + 0.329 * s,
  ];
}

const POINT_VERTEX = `
attribute vec3 color;
varying vec3 vColor;
uniform float uPointSize;
void main() {
  vColor = color;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = uPointSize;
  gl_Position = projectionMatrix * mv;
}
`;

const POINT_FRAGMENT = `
varying vec3 vColor;
void main() {
  vec2 c = gl_PointCoord - vec2(0.5);
  if (length(c) > 0.5) discard;
  gl_FragColor = vec4(vColor, 1.0);
}
`;

export interface PointCloudOptions {
  positions: Float32Array | [number[], number[], number[]];
  values?: number[];
  mode?: ColorMode;
  baseColor?: [number, number, number];
  pointSize?: number;
}

function flatten(positions: PointCloudOptions["positions"]): Float32Array {
  if (positions instanceof Float32Array) return positions;
  const [xs, ys, zs] = positions;
  const n = xs.length;
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    out[i * 3] = xs[i];
    out[i * 3 + 1] = ys[i];
    out[i * 3 + 2] = zs[i];
  }
  return out;
}

export function buildPointCloud(opts: PointCloudOptions): THREE.Points {
  const positions = flatten(opts.positions);
  const n = positions.length / 3;
  const colors = new Float32Array(n * 3);
  const mode = opts.mode ?? "uniform";
  const base = opts.baseColor ?? [0.5, 0.7, 1.0];

  if (mode === "uniform" || !opts.values) {
    for (let i = 0; i < n; i++) {
      colors[i * 3] = base[0];
      colors[i * 3 + 1] = base[1];
      colors[i * 3 + 2] = base[2];
    }
  } else if (mode === "neighbor") {
    for (let i = 0; i < n; i++) {
      const idx = (Math.floor(opts.values[i]) % NEIGHBOR_PALETTE.length + NEIGHBOR_PALETTE.length) % NEIGHBOR_PALETTE.length;
      const c = NEIGHBOR_PALETTE[idx];
      colors[i * 3] = c[0];
      colors[i * 3 + 1] = c[1];
      colors[i * 3 + 2] = c[2];
    }
  } else {
    let lo = Infinity, hi = -Infinity;
    for (const v of opts.values) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    const range = hi - lo;
    for (let i = 0; i < n; i++) {
      const t = range > 0 ? (opts.values[i] - lo) / range : 0.5;
      const [r, g, b] = viridis(t);
      colors[i * 3] = r;
      colors[i * 3 + 1] = g;
      colors[i * 3 + 2] = b;
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geom.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geom.computeBoundingSphere();

  const mat = new THREE.ShaderMaterial({
    uniforms: { uPointSize: { value: opts.pointSize ?? 5.0 } },
    vertexShader: POINT_VERTEX,
    fragmentShader: POINT_FRAGMENT,
    transparent: false,
    depthWrite: true,
  });

  return new THREE.Points(geom, mat);
}

export function disposePointCloud(points: THREE.Points): void {
  points.geometry.dispose();
  (points.material as THREE.Material).dispose();
}
