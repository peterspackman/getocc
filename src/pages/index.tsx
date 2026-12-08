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
      <div className={styles.figure}>
        <HeroShape />
      </div>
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
        <GetIt />
      </main>
    </Layout>
  );
}
