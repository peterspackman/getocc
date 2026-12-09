import type { SidebarsConfig } from '@docusaurus/plugin-content-docs';

const sidebars: SidebarsConfig = {
  tutorialSidebar: [
    'intro',
    {
      type: 'category',
      label: 'Tutorials',
      collapsed: false,
      items: [
        'basic-scf-calculations',
        'wavefunction-analysis',
        'crystal-lattice-energies',
        'crystal-growth-morphology',
      ],
    },
    {
      type: 'category',
      label: 'Examples',
      collapsed: false,
      link: {type: 'doc', id: 'examples/index'},
      items: [
        {
          type: 'category',
          label: 'Calculations',
          collapsed: true,
          items: ['examples/scf', 'examples/wavefunction-analysis', 'examples/df', 'examples/correlation'],
        },
        {
          type: 'category',
          label: 'Geometry',
          collapsed: true,
          items: ['examples/geometry-optimization', 'examples/transition-state', 'examples/neb'],
        },
        {
          type: 'category',
          label: 'xTB',
          collapsed: true,
          items: ['examples/xtb-single-point', 'examples/xtb-open-shell'],
        },
        {
          type: 'category',
          label: 'Surfaces and grids',
          collapsed: true,
          items: ['examples/cube', 'examples/isosurface'],
        },
        {
          type: 'category',
          label: 'Crystals',
          collapsed: true,
          items: ['examples/cg', 'examples/cosmors-solvation', 'examples/packing-similarity', 'examples/acoustic-velocities'],
        },
        {
          type: 'category',
          label: 'Data',
          collapsed: true,
          items: ['examples/matrix-basics'],
        },
      ],
    },
    {
      type: 'category',
      label: 'Command line',
      collapsed: false,
      items: [
        'cli/overview',
        'cli/scf',
        'cli/elat',
        'cli/cg',
        'cli/dma',
        'cli/cube',
        'cli/isosurface',
        'cli/lua',
        {
          type: 'category',
          label: 'More commands',
          collapsed: true,
          items: ['cli/tb', 'cli/elastic', 'cli/dimers', 'cli/compack', 'cli/describe'],
        },
      ],
    },
    {
      type: 'category',
      label: 'Features',
      collapsed: false,
      items: [
        'features/methods',
        'features/geometry',
        'features/performance',
        'features/solvation',
        'features/file-formats',
      ],
    },
    'references',
  ],
};

export default sidebars;
