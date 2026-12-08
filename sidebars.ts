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
      items: ['cli/overview', 'cli/scf', 'cli/tb', 'cli/dma', 'cli/cube', 'cli/elat', 'cli/cg'],
    },
    'references',
  ],
};

export default sidebars;
