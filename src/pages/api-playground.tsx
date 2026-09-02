import type { ReactNode } from 'react';
import Layout from '@theme/Layout';
import Heading from '@theme/Heading';
import Link from '@docusaurus/Link';
import Notebook from '@site/src/components/Notebook';
import styles from './api-playground.module.css';

export default function ApiPlayground(): ReactNode {
  return (
    <Layout
      title="API playground"
      description="Run the occjs JavaScript API in your browser and browse what it exposes"
    >
      <main className={styles.page}>
        <header className={styles.intro}>
          <Heading as="h1" className={styles.title}>
            API playground
          </Heading>
          <p className={styles.lede}>
            A reactive notebook over the <code>@peterspackman/occjs</code> JavaScript API — the
            same calculations the <Link to="/try">terminal</Link> runs, reached through code
            instead of the command line. Cells form a dependency graph: change a geometry or a
            basis set and everything downstream recomputes.
          </p>
          <p className={styles.note}>
            Experimental: the bindings are generated from OCC&apos;s C++ classes and are not a
            settled API. The <Link href="pathname:///api/cpp/">C++ reference</Link> is the place to
            understand what a class does; the index on the right is what this build actually
            exposes.
          </p>
        </header>
        <Notebook />
      </main>
    </Layout>
  );
}
