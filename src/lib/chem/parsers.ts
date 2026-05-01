import { buildStructureData } from "../molview/adapter";
import type { StructureData } from "../molview/data/types";
import type { Lattice } from "./cell";
import { getAtomicNumber } from "./elements";
import { parseLattice } from "./cell";

export function parseXyz(xyz: string, name = "structure"): StructureData {
  const lines = xyz.trim().split(/\r?\n/);
  const n = parseInt(lines[0]);
  if (!Number.isFinite(n)) throw new Error("Invalid XYZ: first line is not an atom count");

  const lattice: Lattice | null = parseLattice(xyz);
  const positions: number[] = [];
  const atomicNumbers: number[] = [];

  for (let i = 0; i < n; i++) {
    const parts = lines[i + 2]?.trim().split(/\s+/) ?? [];
    if (parts.length < 4) continue;
    const z = getAtomicNumber(parts[0]);
    const x = parseFloat(parts[1]);
    const y = parseFloat(parts[2]);
    const zc = parseFloat(parts[3]);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(zc)) continue;
    atomicNumbers.push(z);
    positions.push(x, y, zc);
  }

  return buildStructureData(positions, atomicNumbers, lattice, { name });
}

/** Minimal PDB parser: ATOM/HETATM records, columns per the PDB spec. */
export function parsePdb(pdb: string, name = "structure"): StructureData {
  const positions: number[] = [];
  const atomicNumbers: number[] = [];

  for (const raw of pdb.split(/\r?\n/)) {
    const tag = raw.slice(0, 6);
    if (tag !== "ATOM  " && tag !== "HETATM") continue;

    const x = parseFloat(raw.slice(30, 38));
    const y = parseFloat(raw.slice(38, 46));
    const z = parseFloat(raw.slice(46, 54));
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;

    let element = raw.slice(76, 78).trim();
    if (!element) {
      const atomName = raw.slice(12, 16).trim();
      element = atomName.replace(/[^A-Za-z]/g, "").slice(0, 2);
      if (element.length === 2 && /[a-z]/.test(element[0])) element = element[0].toUpperCase();
    }
    atomicNumbers.push(getAtomicNumber(element));
    positions.push(x, y, z);
  }

  return buildStructureData(positions, atomicNumbers, null, { name });
}

/** Minimal CIF parser: cell parameters + asymmetric unit (no symmetry expansion). */
export function parseCif(cif: string, name = "structure"): StructureData {
  let a = 1, b = 1, c = 1, alpha = 90, beta = 90, gamma = 90;
  const positions: number[] = [];
  const atomicNumbers: number[] = [];

  const lines = cif.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.startsWith("_cell_length_a")) a = parseFloat(line.split(/\s+/)[1]);
    else if (line.startsWith("_cell_length_b")) b = parseFloat(line.split(/\s+/)[1]);
    else if (line.startsWith("_cell_length_c")) c = parseFloat(line.split(/\s+/)[1]);
    else if (line.startsWith("_cell_angle_alpha")) alpha = parseFloat(line.split(/\s+/)[1]);
    else if (line.startsWith("_cell_angle_beta")) beta = parseFloat(line.split(/\s+/)[1]);
    else if (line.startsWith("_cell_angle_gamma")) gamma = parseFloat(line.split(/\s+/)[1]);
  }

  // Locate the atom_site loop and column ordering
  let inLoop = false;
  let inHeader = false;
  const colNames: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line === "loop_") {
      inLoop = true;
      inHeader = true;
      colNames.length = 0;
      continue;
    }
    if (!inLoop) continue;
    if (inHeader && line.startsWith("_")) {
      colNames.push(line);
      continue;
    }
    if (inHeader) {
      // First non-header line — only proceed if this loop is an atom_site loop
      inHeader = false;
      if (!colNames.some((c) => c.startsWith("_atom_site_"))) {
        inLoop = false;
        continue;
      }
    }
    if (line === "" || line.startsWith("loop_") || line.startsWith("data_")) {
      inLoop = false;
      if (line === "loop_") { inLoop = true; inHeader = true; colNames.length = 0; }
      continue;
    }

    const parts = line.split(/\s+/);
    if (parts.length < colNames.length) continue;

    const sym = colNames.indexOf("_atom_site_type_symbol");
    const labelIdx = colNames.indexOf("_atom_site_label");
    const fxIdx = colNames.indexOf("_atom_site_fract_x");
    const fyIdx = colNames.indexOf("_atom_site_fract_y");
    const fzIdx = colNames.indexOf("_atom_site_fract_z");
    if (fxIdx < 0 || fyIdx < 0 || fzIdx < 0) { inLoop = false; continue; }

    const elementToken = parts[sym >= 0 ? sym : labelIdx];
    const element = elementToken.replace(/[^A-Za-z]/g, "");
    const fx = parseFloat(parts[fxIdx]);
    const fy = parseFloat(parts[fyIdx]);
    const fz = parseFloat(parts[fzIdx]);
    if (!Number.isFinite(fx) || !Number.isFinite(fy) || !Number.isFinite(fz)) continue;

    // Convert fractional to Cartesian using a, b, c, α, β, γ
    const ar = (alpha * Math.PI) / 180;
    const br = (beta * Math.PI) / 180;
    const gr = (gamma * Math.PI) / 180;
    const cosA = Math.cos(ar), cosB = Math.cos(br), cosG = Math.cos(gr), sinG = Math.sin(gr);
    const v = Math.sqrt(1 - cosA * cosA - cosB * cosB - cosG * cosG + 2 * cosA * cosB * cosG);
    const m00 = a;
    const m01 = b * cosG;
    const m02 = c * cosB;
    const m11 = b * sinG;
    const m12 = c * (cosA - cosB * cosG) / sinG;
    const m22 = c * v / sinG;

    const x = fx * m00 + fy * m01 + fz * m02;
    const y = fy * m11 + fz * m12;
    const z = fz * m22;

    atomicNumbers.push(getAtomicNumber(element));
    positions.push(x, y, z);
  }

  // Build lattice from cell parameters (same convention as the matrix above)
  const ar = (alpha * Math.PI) / 180;
  const br = (beta * Math.PI) / 180;
  const gr = (gamma * Math.PI) / 180;
  const cosA = Math.cos(ar), cosB = Math.cos(br), cosG = Math.cos(gr), sinG = Math.sin(gr);
  const v = Math.sqrt(1 - cosA * cosA - cosB * cosB - cosG * cosG + 2 * cosA * cosB * cosG);
  const lattice: Lattice = {
    a: [a, 0, 0],
    b: [b * cosG, b * sinG, 0],
    c: [c * cosB, c * (cosA - cosB * cosG) / sinG, c * v / sinG],
  };

  return buildStructureData(positions, atomicNumbers, lattice, { name });
}
