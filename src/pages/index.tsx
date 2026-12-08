import type { ReactNode } from 'react';
import Link from '@docusaurus/Link';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import Layout from '@theme/Layout';
import Heading from '@theme/Heading';
import InteractiveCommand from '@site/src/components/InteractiveCommand';
import HeroShape from '@site/src/components/HeroShape';

import styles from './index.module.css';

const WATER_XYZ = `3

O 0.0000000 0.0000000 0.1192419
H 0.0000000 0.7632609 -0.4769676
H 0.0000000 -0.7632609 -0.4769676`;

function Hero(): ReactNode {
  return (
    <section className={styles.hero}>
      <div className={styles.heroCopy}>
        <p className={styles.prompt} aria-label="Command">
          <span className={styles.dollar} aria-hidden="true">
            ${' '}
          </span>
          occ cg urea.cif -s water
        </p>
        <Heading as="h1" className={styles.headline}>
          Open-source quantum chemistry for molecules and crystals
        </Heading>
        <p className={styles.lede}>
          Hartree–Fock, DFT, GFN2-xTB and coupled cluster. Lattice energies, solvation, and the
          shapes crystals grow into. One command-line program and C++ library, with Python and
          JavaScript bindings.
        </p>
        <div className={styles.actions}>
          <Link
            className="button button--primary button--lg"
            href="https://github.com/peterspackman/occ/releases"
          >
            Download
          </Link>
          <Link className="button button--outline button--secondary button--lg" to="/docs/intro">
            Read the docs
          </Link>
        </div>
      </div>
      <figure className={styles.figure}>
        <HeroShape />
        <figcaption className={styles.caption}>
          Urea&apos;s predicted crystal shape, from the command above: lattice energy −128.4
          kJ/mol, solubility log S = 0.48. About 4 s on a laptop. Drag to turn it.
        </figcaption>
      </figure>
    </section>
  );
}

function TryIt(): ReactNode {
  return (
    <section className={styles.section}>
      <Heading as="h2" className={styles.sectionTitle}>
        Run it here
      </Heading>
      <p className={styles.sectionLede}>
        A ωB97X/def2-SVP calculation on water. Press Run, or edit the command first.
      </p>
      <InteractiveCommand
        command="occ scf water.xyz wb97x def2-svp -o fchk"
        inputFiles={{ 'water.xyz': WATER_XYZ }}
        expectedOutputs={['water.owf.fchk']}
        maxHeight="360px"
      />
      <p className={styles.demoNote}>
        That&apos;s the real <code>occ</code>, compiled to WebAssembly: about 35 MB on the first run,
        cached after that. Nothing leaves your browser. There&apos;s a{' '}
        <Link to="/try">full terminal</Link> too.
      </p>
    </section>
  );
}

type Subcommand = { name: string; to: string; what: string };

const MOLECULES: Subcommand[] = [
  { name: 'scf', to: '/docs/cli/scf', what: 'HF, DFT, MP2, CCSD(T); optimise, find transition states, frequencies' },
  { name: 'tb', to: '/docs/cli/tb', what: 'GFN2-xTB, for molecules and periodic crystals' },
  { name: 'dma', to: '/docs/cli/dma', what: 'distributed multipoles, charges, bond orders' },
  { name: 'cube', to: '/docs/cli/cube', what: 'densities, potentials and orbitals on a grid' },
  { name: 'isosurface', to: '/docs/cli/overview#isosurface', what: 'Hirshfeld and other surfaces, as meshes' },
  { name: 'cosmo-rs', to: '/docs/features/solvation#opencosmo-rs', what: 'openCOSMO-RS solvation free energies' },
];

const CRYSTALS: Subcommand[] = [
  { name: 'elat', to: '/docs/cli/elat', what: 'lattice energies, pair by pair' },
  { name: 'cg', to: '/docs/cli/cg', what: 'interactions in solvent, surface energies, crystal shape' },
  { name: 'dimers', to: '/docs/cli/overview#dimers', what: 'the unique molecular pairs in a crystal' },
  { name: 'elastic_fit', to: '/docs/cli/overview#elastic_fit', what: 'elastic tensors from pair energies' },
  { name: 'compack', to: '/docs/cli/overview#compack', what: 'do two structures pack the same way?' },
  { name: 'describe', to: '/docs/cli/overview#describe', what: 'RINSE hashes and other descriptors' },
];

function CommandList({ title, items }: { title: string; items: Subcommand[] }): ReactNode {
  return (
    <div>
      <Heading as="h3" className={styles.groupTitle}>
        {title}
      </Heading>
      <dl className={styles.commands}>
        {items.map((c) => (
          <div key={c.name} className={styles.command}>
            <dt>
              <Link to={c.to} className={styles.commandName}>
                {c.name}
              </Link>
            </dt>
            <dd>{c.what}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Commands(): ReactNode {
  return (
    <section className={styles.section}>
      <Heading as="h2" className={styles.sectionTitle}>
        What it does
      </Heading>
      <p className={styles.sectionLede}>
        Everything is a subcommand of <code>occ</code>. The main ones:
      </p>
      <div className={styles.groups}>
        <CommandList title="Molecules" items={MOLECULES} />
        <CommandList title="Crystals" items={CRYSTALS} />
      </div>
      <p className={styles.more}>
        <Link to="/docs/cli/overview">All subcommands</Link>, or <code>occ --help</code>.
      </p>
    </section>
  );
}

function GetIt(): ReactNode {
  return (
    <section className={styles.section}>
      <Heading as="h2" className={styles.sectionTitle}>
        Get it
      </Heading>
      <dl className={styles.install}>
        <div>
          <dt>Command line</dt>
          <dd>
            macOS, Linux and Windows binaries on{' '}
            <Link href="https://github.com/peterspackman/occ/releases">GitHub</Link>
          </dd>
        </div>
        <div>
          <dt>Python</dt>
          <dd>
            <code>pip install occpy</code>
            <br />
            <Link href="pathname:///api/python/occpy.html">API reference</Link>
          </dd>
        </div>
        <div>
          <dt>JavaScript</dt>
          <dd>
            <code>npm install @peterspackman/occjs</code>
          </dd>
        </div>
        <div>
          <dt>C++</dt>
          <dd>
            <Link href="https://github.com/peterspackman/occ">Source on GitHub</Link>
            <br />
            <Link href="pathname:///api/cpp/">API reference</Link>
          </dd>
        </div>
      </dl>
      <p className={styles.more}>
        occ runs the calculations behind <Link href="https://crystalexplorer.net/">CrystalExplorer</Link>
        . If it helps your research, please <Link to="/docs/references">cite it</Link>.
      </p>
    </section>
  );
}

export default function Home(): ReactNode {
  const { siteConfig } = useDocusaurusContext();
  return (
    <Layout
      title={siteConfig.title}
      description="occ: open-source quantum chemistry and crystallography, on your machine or in the browser"
    >
      <main className={styles.main}>
        <Hero />
        <TryIt />
        <Commands />
        <GetIt />
      </main>
    </Layout>
  );
}
