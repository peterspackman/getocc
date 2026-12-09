import type { SidebarsConfig } from '@docusaurus/plugin-content-docs';

// One sidebar per navbar section (Docs, Examples, Commands), so each page shows only
// its own section. Groups are headings, not collapsible folders: nothing is more
// than two levels deep and everything is visible without clicking.

type Item =
  | { type: 'doc'; id: string; label?: string; className?: string }
  | { type: 'category'; label: string; collapsible: boolean; className?: string; items: Item[] };

const group = (label: string, items: Item[]): Item => ({
  type: 'category',
  label,
  collapsible: false,
  className: 'sidebar-group',
  items,
});

const doc = (id: string, label: string): Item => ({ type: 'doc', id, label });

// Commands are set in monospace, as they are typed.
const command = (name: string): Item => ({ type: 'doc', id: `cli/${name}`, className: 'sidebar-command' });

const sidebars: SidebarsConfig = {
  docs: [
    doc('intro', 'Introduction'),
    group('Tutorials', [
      doc('basic-scf-calculations', 'SCF calculations'),
      doc('wavefunction-analysis', 'Wavefunction analysis'),
      doc('crystal-lattice-energies', 'Lattice energies'),
      doc('crystal-growth-morphology', 'Crystal growth'),
    ]),
    group('Guides', [
      doc('features/methods', 'Methods'),
      doc('features/geometry', 'Geometry and frequencies'),
      doc('features/performance', 'Integrals and speed'),
      doc('features/solvation', 'Solvation'),
      doc('features/file-formats', 'File formats'),
    ]),
    doc('references', 'References'),
  ],

  examples: [
    doc('examples/index', 'Overview'),
    group('Calculations', [
      doc('examples/scf', 'Hartree–Fock'),
      doc('examples/wavefunction-analysis', 'Wavefunction analysis'),
      doc('examples/df', 'Density fitting'),
      doc('examples/correlation', 'MP2 and coupled cluster'),
    ]),
    group('Geometry', [
      doc('examples/geometry-optimization', 'Optimisation and frequencies'),
      doc('examples/transition-state', 'Transition state'),
      doc('examples/neb', 'Nudged elastic band'),
    ]),
    group('xTB', [
      doc('examples/xtb-single-point', 'Single point'),
      doc('examples/xtb-open-shell', 'Open shell'),
    ]),
    group('Surfaces and grids', [
      doc('examples/cube', 'Cube files'),
      doc('examples/isosurface', 'Isosurfaces'),
    ]),
    group('Crystals', [
      doc('examples/cg', 'Crystal growth'),
      doc('examples/cosmors-solvation', 'COSMO-RS solvation'),
      doc('examples/packing-similarity', 'Packing similarity'),
      doc('examples/acoustic-velocities', 'Acoustic velocities'),
    ]),
    group('Data', [doc('examples/matrix-basics', 'Matrices and vectors')]),
  ],

  commands: [
    doc('cli/overview', 'Overview'),
    group('Commands', ['scf', 'elat', 'cg', 'dma', 'cube', 'isosurface', 'lua'].map(command)),
    group('More', ['tb', 'elastic', 'dimers', 'compack', 'describe'].map(command)),
  ],
};

export default sidebars;
