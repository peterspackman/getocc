import type { ReactNode } from 'react';
import Link from '@docusaurus/Link';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import Layout from '@theme/Layout';
import Heading from '@theme/Heading';
import InteractiveCommand from '@site/src/components/InteractiveCommand';

import styles from './index.module.css';

const WATER_XYZ = `3

O 0.0000000 0.0000000 0.1192419
H 0.0000000 0.7632609 -0.4769676
H 0.0000000 -0.7632609 -0.4769676`;

function GitHubMark(): ReactNode {
  return (
    <svg
      className={styles.repoIcon}
      viewBox="0 0 16 16"
      width="18"
      height="18"
      aria-hidden="true"
      fill="currentColor"
    >
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 2-.27c.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
    </svg>
  );
}

function Hero(): ReactNode {
  return (
    <section className={styles.hero}>
      <div className={styles.heroCopy}>
        <Heading as="h1" className={styles.headline}>
          Quantum chemistry for molecules and crystals
        </Heading>
        <p className={styles.lede}>
          An open-source C++ library and command-line program for quantum chemistry and
          crystallography: Hartree–Fock and DFT calculations, wavefunction analysis, and the
          lattice energies and growth morphology of molecular crystals.
        </p>
        <Link className={styles.repoButton} href="https://github.com/peterspackman/occ">
          <GitHubMark />
          <span className={styles.repoName}>peterspackman/occ</span>
          <span className={styles.repoArrow} aria-hidden="true">
            ↗
          </span>
        </Link>
        <div className={styles.actions}>
          <Link
            className="button button--primary button--lg"
            href="https://github.com/peterspackman/occ/releases"
          >
            Download
          </Link>
          <Link className="button button--outline button--secondary button--lg" to="/docs/intro">
            Tutorials
          </Link>
        </div>
        <p className={styles.tryLine}>
          Or <Link to="/try">run it in your browser</Link> — no install.
        </p>
      </div>
      <div className={styles.heroDemo}>
        <p className={styles.demoLabel}>A ωB97X/def2-SVP calculation on water. Press Run.</p>
        <InteractiveCommand
          command="occ scf water.xyz wb97x def2-svp -o fchk"
          inputFiles={{ 'water.xyz': WATER_XYZ }}
          expectedOutputs={['water.owf.fchk']}
          maxHeight="360px"
        />
        <ol className={styles.steps}>
          <li>
            <strong>The same program.</strong> OCC compiled to WebAssembly — the commands here are
            the ones you would type into a shell.
          </li>
          <li>
            <strong>First run downloads it.</strong> About 30 MB, cached by your browser. After
            that, commands start straight away.
          </li>
          <li>
            <strong>Files stay in the page.</strong> Every example shares one in-memory filesystem,
            so a wavefunction from one command feeds the next. Nothing is uploaded.
          </li>
        </ol>
      </div>
    </section>
  );
}

type Capability = {
  title: string;
  body: string;
  commands: string[];
};

const CAPABILITIES: Capability[] = [
  {
    title: 'Electronic structure',
    body: 'Hartree–Fock and DFT single points on molecules, restricted or unrestricted — or GFN2-xTB when you want an answer in milliseconds.',
    commands: ['scf', 'tb'],
  },
  {
    title: 'Wavefunction analysis',
    body: 'Electron density, electrostatic potential and individual orbitals on a grid. Hirshfeld and ESP isosurfaces, and distributed multipoles.',
    commands: ['cube', 'isosurface', 'dma'],
  },
  {
    title: 'Crystal interactions',
    body: 'Find the unique dimers in a crystal, compute their interaction energies, and sum them to a converged lattice energy.',
    commands: ['dimers', 'pair', 'elat'],
  },
  {
    title: 'Growth and mechanics',
    body: 'Surface energies and predicted morphology, in vacuum or in solvent, plus elastic tensors fitted from pairwise energies.',
    commands: ['cg', 'elastic'],
  },
];

function Capabilities(): ReactNode {
  return (
    <section className={styles.section} aria-label="Capabilities">
      <div className={styles.caps}>
        {CAPABILITIES.map((cap) => (
          <div key={cap.title} className={styles.cap}>
            <Heading as="h3" className={styles.capTitle}>
              {cap.title}
            </Heading>
            <p className={styles.capBody}>{cap.body}</p>
            <p className={styles.cmds}>
              {cap.commands.map((command) => (
                <code key={command} className={styles.cmd}>
                  <span className={styles.cmdPrefix}>occ </span>
                  {command}
                </code>
              ))}
            </p>
          </div>
        ))}
      </div>
      <p className={styles.note}>
        Interaction energies can use CrystalExplorer&apos;s CE models, GFN2-xTB, or multipole
        force fields. <code>occ --help</code> lists everything else.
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
      <div className={styles.install}>
        <div>
          <h3 className={styles.installTitle}>Command line</h3>
          <p>
            macOS, Linux and Windows binaries on{' '}
            <Link href="https://github.com/peterspackman/occ/releases">GitHub releases</Link>.
          </p>
        </div>
        <div>
          <h3 className={styles.installTitle}>Python</h3>
          <p>
            <code>pip install occpy</code>
            <br />
            <Link href="pathname:///api/python/occpy.html">API reference</Link>
          </p>
        </div>
        <div>
          <h3 className={styles.installTitle}>JavaScript</h3>
          <p>
            <code>npm install @peterspackman/occjs</code>
          </p>
        </div>
        <div>
          <h3 className={styles.installTitle}>C++</h3>
          <p>
            <Link href="https://github.com/peterspackman/occ">Source on GitHub</Link>
            <br />
            <Link href="pathname:///api/cpp/">API reference</Link>
          </p>
        </div>
      </div>
      <p className={styles.note}>
        OCC runs the calculations behind{' '}
        <Link href="https://crystalexplorer.net/">CrystalExplorer</Link>; see what else is{' '}
        <Link to="/built-with-occ">built with OCC</Link>. If it contributes to your research,
        please <Link to="/docs/references">cite it</Link> — releases are archived on{' '}
        <Link href="https://doi.org/10.5281/zenodo.10703204">Zenodo</Link>.
      </p>
    </section>
  );
}

export default function Home(): ReactNode {
  const { siteConfig } = useDocusaurusContext();
  return (
    <Layout
      title={siteConfig.title}
      description="OCC — quantum chemistry and crystallography, on your machine or in the browser"
    >
      <main className={styles.main}>
        <Hero />
        <Capabilities />
        <GetIt />
      </main>
    </Layout>
  );
}
