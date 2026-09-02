// The notebook people land on. It is written to be read top to bottom as
// documentation, and every cell recomputes when the one above it changes —
// pick a different basis in the dropdown and the energy follows.

export interface CellSource {
  id: string;
  source: string;
  /** Shown above the cell as prose rather than code. */
  note?: string;
}

export const DEFAULT_CELLS: CellSource[] = [
  {
    id: 'geometry',
    note: 'Cells are named. Anything referring to a name re-runs when that name changes.',
    source: `geometry = \`3

O  0.0000000  0.0000000  0.1192419
H  0.0000000  0.7632609 -0.4769676
H  0.0000000 -0.7632609 -0.4769676\``,
  },
  {
    id: 'molecule',
    note: 'Returning an object renders it as an expandable tree — open it to see what you can call.',
    source: 'molecule = moleculeFromXYZ(geometry)',
  },
  {
    id: 'basisName',
    note: 'A view is a cell whose value is whatever the control currently holds.',
    source: `viewof basisName = {
  const select = html\`<select>
    <option>sto-3g</option>
    <option selected>3-21g</option>
    <option>def2-svp</option>
  </select>\`;
  select.value = "3-21g";
  return select;
}`,
  },
  {
    id: 'basis',
    source: 'basis = Module.AOBasis.load(molecule.atoms(), basisName)',
  },
  {
    id: 'energy',
    note: 'Change the basis above and this recomputes on its own.',
    source: `energy = {
  const scf = new Module.HartreeFockSCF(new Module.HartreeFock(basis));
  return scf.run();
}`,
  },
  {
    id: 'summary',
    source:
      'summary = `${molecule.size()} atoms · ${basis.nbf()} basis functions · ' +
      'HF/${basisName} = ${energy.toFixed(9)} Hartree`',
  },
];
