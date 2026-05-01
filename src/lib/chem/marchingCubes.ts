import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { EDGE_TABLE, TRI_TABLE, EDGE_VERT } from "./marchingCubesTables";
import type { CubeData } from "./cube";

/**
 * Standard Lorensen marching cubes for a regular voxel grid.
 *
 * The grid is indexed (i, j, k) with k-fastest (matching Gaussian cube order):
 *   index = i * ny * nz + j * nz + k
 *
 * Voxel corner positions are origin + i·v0 + j·v1 + k·v2.
 *
 * Returns a non-indexed BufferGeometry with computed vertex normals. Pass
 * the result through `BufferGeometryUtils.mergeVertices` if you want a
 * welded mesh (it's not necessary for visual quality).
 */
export function marchingCubes(cube: CubeData, isovalue: number): THREE.BufferGeometry {
  const { values, nx, ny, nz, origin, voxel } = cube;
  const [v0, v1, v2] = voxel;

  const positions: number[] = [];
  const cornerVal = new Array<number>(8);
  const cornerPos: Array<[number, number, number]> = Array.from({ length: 8 }, () => [0, 0, 0]);

  const setCorner = (slot: number, i: number, j: number, k: number) => {
    const idx = i * ny * nz + j * nz + k;
    cornerVal[slot] = values[idx];
    const x = origin[0] + i * v0[0] + j * v1[0] + k * v2[0];
    const y = origin[1] + i * v0[1] + j * v1[1] + k * v2[1];
    const z = origin[2] + i * v0[2] + j * v1[2] + k * v2[2];
    cornerPos[slot][0] = x;
    cornerPos[slot][1] = y;
    cornerPos[slot][2] = z;
  };

  const edgePos = Array.from({ length: 12 }, () => [0, 0, 0] as [number, number, number]);

  for (let i = 0; i < nx - 1; i++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let k = 0; k < nz - 1; k++) {
        setCorner(0, i,     j,     k);
        setCorner(1, i + 1, j,     k);
        setCorner(2, i + 1, j + 1, k);
        setCorner(3, i,     j + 1, k);
        setCorner(4, i,     j,     k + 1);
        setCorner(5, i + 1, j,     k + 1);
        setCorner(6, i + 1, j + 1, k + 1);
        setCorner(7, i,     j + 1, k + 1);

        let cubeIndex = 0;
        for (let c = 0; c < 8; c++) {
          if (cornerVal[c] >= isovalue) cubeIndex |= 1 << c;
        }

        const edgeMask = EDGE_TABLE[cubeIndex];
        if (edgeMask === 0) continue;

        for (let e = 0; e < 12; e++) {
          if ((edgeMask & (1 << e)) === 0) continue;
          const [a, b] = EDGE_VERT[e];
          const va = cornerVal[a];
          const vb = cornerVal[b];
          const pa = cornerPos[a];
          const pb = cornerPos[b];
          const denom = vb - va;
          const t = Math.abs(denom) > 1e-12 ? (isovalue - va) / denom : 0.5;
          edgePos[e][0] = pa[0] + t * (pb[0] - pa[0]);
          edgePos[e][1] = pa[1] + t * (pb[1] - pa[1]);
          edgePos[e][2] = pa[2] + t * (pb[2] - pa[2]);
        }

        const tri = TRI_TABLE[cubeIndex];
        for (let t = 0; t < tri.length; t += 3) {
          const e1 = tri[t];
          const e2 = tri[t + 1];
          const e3 = tri[t + 2];
          positions.push(
            edgePos[e1][0], edgePos[e1][1], edgePos[e1][2],
            edgePos[e2][0], edgePos[e2][1], edgePos[e2][2],
            edgePos[e3][0], edgePos[e3][1], edgePos[e3][2],
          );
        }
      }
    }
  }

  const raw = new THREE.BufferGeometry();
  raw.setAttribute("position", new THREE.BufferAttribute(new Float32Array(positions), 3));
  // Weld coincident vertices so the surface shades smoothly — without this,
  // each triangle has its own normals and the isosurface looks faceted.
  const geometry = mergeVertices(raw, 1e-5);
  raw.dispose();
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}
