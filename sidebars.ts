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
