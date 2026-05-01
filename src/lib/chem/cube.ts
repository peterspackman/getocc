import { buildStructureData } from "../molview/adapter";
import type { StructureData } from "../molview/data/types";

const BOHR_TO_ANG = 0.529177210903;

export interface CubeData {
  /** Voxel grid scalar values, indexed (i, j, k) → i*ny*nz + j*nz + k */
  values: Float32Array;
  /** Grid dimensions */
  nx: number;
  ny: number;
  nz: number;
  /** Origin in Angstrom */
  origin: [number, number, number];
  /** Voxel basis vectors (rows) in Angstrom — voxel[i][j] = vec_i × component j */
  voxel: [
    [number, number, number],
    [number, number, number],
    [number, number, number],
  ];
  /** Min/max scalar values */
  min: number;
  max: number;
  /** The atoms parsed from the cube header (in Angstrom) */
  structure: StructureData;
}

/** Parse a Gaussian cube file. Coordinates are converted from Bohr to Angstrom. */
export function parseCube(text: string): CubeData {
  const tokens = text.trim().split(/\s+/);
  let p = 0;
  const next = () => tokens[p++];
  const nextNumber = () => parseFloat(next());
  const nextInt = () => parseInt(next(), 10);

  // Header has two comment lines — split on newlines to skip them
  const lines = text.split(/\r?\n/);
  // Comments occupy lines[0] and lines[1]; skip past them by counting tokens.
  // Tokens up to end-of-line[1] are the comment tokens.
  const commentEndOffset = (lines[0] + " " + lines[1]).trim().split(/\s+/).length;
  p = commentEndOffset;

  let natoms = nextInt();
  const ox = nextNumber() * BOHR_TO_ANG;
  const oy = nextNumber() * BOHR_TO_ANG;
  const oz = nextNumber() * BOHR_TO_ANG;

  const orbitalRowPresent = natoms < 0;
  natoms = Math.abs(natoms);

  const nx = nextInt();
  const vxx = nextNumber() * BOHR_TO_ANG;
  const vxy = nextNumber() * BOHR_TO_ANG;
  const vxz = nextNumber() * BOHR_TO_ANG;

  const ny = nextInt();
  const vyx = nextNumber() * BOHR_TO_ANG;
  const vyy = nextNumber() * BOHR_TO_ANG;
  const vyz = nextNumber() * BOHR_TO_ANG;

  const nz = nextInt();
  const vzx = nextNumber() * BOHR_TO_ANG;
  const vzy = nextNumber() * BOHR_TO_ANG;
  const vzz = nextNumber() * BOHR_TO_ANG;

  const positions: number[] = [];
  const atomicNumbers: number[] = [];
  for (let i = 0; i < natoms; i++) {
    const z = nextInt();
    next(); // charge — ignored
    const x = nextNumber() * BOHR_TO_ANG;
    const y = nextNumber() * BOHR_TO_ANG;
    const zc = nextNumber() * BOHR_TO_ANG;
    atomicNumbers.push(z);
    positions.push(x, y, zc);
  }

  // Optional MO header (for natoms<0): nMo, mo_indices...
  if (orbitalRowPresent) {
    const nMo = nextInt();
    for (let i = 0; i < nMo; i++) next();
  }

  const total = nx * ny * nz;
  const values = new Float32Array(total);
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < total; i++) {
    const v = parseFloat(tokens[p++]);
    values[i] = v;
    if (v < min) min = v;
    if (v > max) max = v;
  }

  const structure = buildStructureData(positions, atomicNumbers, null, { name: "cube" });

  return {
    values,
    nx,
    ny,
    nz,
    origin: [ox, oy, oz],
    voxel: [
      [vxx, vxy, vxz],
      [vyx, vyy, vyz],
      [vzx, vzy, vzz],
    ],
    min,
    max,
    structure,
  };
}
