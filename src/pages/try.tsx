import type { ReactNode } from 'react';
import BrowserOnly from '@docusaurus/BrowserOnly';
import Layout from '@theme/Layout';
import Terminal from '@site/src/components/Terminal';

export default function TryPage(): ReactNode {
  return (
    <Layout
      title="Terminal"
      description="Run OCC and GNU-style coreutils in your browser"
      noFooter
    >
      <div style={{ height: 'calc(100vh - var(--ifm-navbar-height))' }}>
        <BrowserOnly>{() => <Terminal />}</BrowserOnly>
      </div>
    </Layout>
  );
}
