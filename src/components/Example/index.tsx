import React from 'react';
import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';
import CodeBlock from '@theme/CodeBlock';
import examples from '@site/docs/examples/_examples.json';
import styles from './styles.module.css';

type Lang = 'py' | 'lua';
interface Run {
  code: string;
  output: string;
  ok: boolean;
  seconds: number;
}

const LANGS: { lang: Lang; label: string; prism: string; file: string; run: (f: string) => string }[] = [
  { lang: 'py', label: 'Python', prism: 'python', file: 'py', run: (f) => `python ${f}` },
  { lang: 'lua', label: 'Lua', prism: 'lua', file: 'lua', run: (f) => `occ lua ${f}` },
];

const SOURCE = 'https://github.com/peterspackman/occ/blob/v0.10.0/examples';

/**
 * One of occ's example scripts in each language it exists in, with the output it gave when
 * run against the release (scripts/gen-examples.ts). Tabs share a group, so a reader's
 * language choice carries across pages.
 */
export default function Example({ name, only }: { name: string; only?: Lang }): React.ReactElement {
  const runs = (examples as Record<string, Partial<Record<Lang, Run>>>)[name];
  if (!runs) throw new Error(`Example: no example named "${name}" in docs/examples/_examples.json`);
  const langs = LANGS.filter((l) => runs[l.lang] && (!only || l.lang === only));

  return (
    <Tabs groupId="example-lang" queryString="lang" className={styles.tabs}>
      {langs.map((l) => {
        const run = runs[l.lang]!;
        const file = `${name}.${l.file}`;
        const dir = l.lang === 'py' ? 'python' : 'lua';
        return (
          <TabItem key={l.lang} value={l.lang === 'py' ? 'python' : 'lua'} label={l.label}>
            <CodeBlock language={l.prism} title={file} showLineNumbers={false}>
              {run.code}
            </CodeBlock>
            <div className={styles.output}>
              <div className={styles.outputHead}>
                <span>
                  Output of <code>{l.run(file)}</code>
                </span>
                <a href={`${SOURCE}/${dir}/${file}`}>Source</a>
              </div>
              <pre className={styles.outputBody}>{run.output}</pre>
            </div>
          </TabItem>
        );
      })}
    </Tabs>
  );
}
