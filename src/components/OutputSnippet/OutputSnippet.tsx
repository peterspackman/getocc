import React, { useEffect, useMemo, useState } from 'react';
import BrowserOnly from '@docusaurus/BrowserOnly';
import { getCommandOutput, subscribeCommandOutputs } from './commandOutputs';
import { Cell, CellHeader, CellTitle, CellEmpty } from '../Cell';
import styles from './styles.module.css';

interface OutputSnippetProps {
  /** The `id` of the <InteractiveCommand> whose output to quote. */
  commandId: string;
  /** Keep only lines matching this pattern. */
  pattern?: string | RegExp;
  /** Keep the range from the first line matching startPattern up to (not including) endPattern. */
  startPattern?: string | RegExp;
  endPattern?: string | RegExp;
  /** Keep a 1-indexed line range. */
  startLine?: number;
  endLine?: number;
  title?: string;
  maxLines?: number;
  highlightPattern?: string | RegExp;
  children?: React.ReactNode;
}

function toRegex(pattern: string | RegExp, flags: string): RegExp {
  return typeof pattern === 'string' ? new RegExp(pattern, flags) : pattern;
}

function extract(output: string, props: OutputSnippetProps): string {
  const { pattern, startPattern, endPattern, startLine, endLine } = props;
  if (startPattern || endPattern) {
    const lines = output.split('\n');
    let start = 0;
    let end = lines.length;
    if (startPattern) {
      const found = lines.findIndex((line) => toRegex(startPattern, '').test(line));
      if (found !== -1) start = found;
    }
    if (endPattern) {
      const regex = toRegex(endPattern, '');
      const found = lines.slice(start + 1).findIndex((line) => regex.test(line));
      if (found !== -1) end = start + 1 + found;
    }
    return lines.slice(start, end).join('\n');
  }
  if (pattern) {
    const matches = output.match(toRegex(pattern, 'gm'));
    return matches ? matches.join('\n') : '';
  }
  if (startLine !== undefined) {
    const lines = output.split('\n');
    return lines.slice(startLine - 1, endLine ?? startLine).join('\n');
  }
  return output;
}

function highlight(text: string, pattern: string | RegExp): React.ReactNode[] {
  const regex = toRegex(pattern, 'g');
  const parts: React.ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(regex)) {
    const index = match.index ?? 0;
    if (match[0].length === 0) continue;
    if (index > last) parts.push(text.slice(last, index));
    parts.push(
      <mark key={index} className={styles.mark}>
        {match[0]}
      </mark>,
    );
    last = index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

function OutputSnippetContent(props: OutputSnippetProps): React.ReactElement {
  const { commandId, title, maxLines, highlightPattern, children } = props;
  const [version, setVersion] = useState(0);

  useEffect(() => subscribeCommandOutputs(() => setVersion((v) => v + 1)), []);

  const { snippet, truncated } = useMemo(() => {
    const output = getCommandOutput(commandId);
    if (!output) return { snippet: '', truncated: false };
    const extracted = extract(output, props);
    if (maxLines) {
      const lines = extracted.split('\n');
      if (lines.length > maxLines) {
        return { snippet: lines.slice(0, maxLines).join('\n'), truncated: true };
      }
    }
    return { snippet: extracted, truncated: false };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, commandId, props.pattern, props.startPattern, props.endPattern, props.startLine, props.endLine, maxLines]);

  if (!snippet) {
    return (
      <CellEmpty className={styles.empty}>
        {title && <strong className={styles.emptyTitle}>{title}</strong>}
        Run the command above and this excerpt fills in.
      </CellEmpty>
    );
  }

  return (
    <Cell className={styles.cell}>
      {title && (
        <CellHeader>
          <CellTitle>{title}</CellTitle>
          <span className={styles.kicker}>output excerpt</span>
        </CellHeader>
      )}
      <pre className={styles.snippet}>
        {highlightPattern ? highlight(snippet, highlightPattern) : snippet}
        {truncated && <span className={styles.ellipsis}>{'\n…'}</span>}
      </pre>
      {children && <div className={styles.explanation}>{children}</div>}
    </Cell>
  );
}

export default function OutputSnippet(props: OutputSnippetProps): React.ReactElement {
  return (
    <BrowserOnly fallback={<div className={styles.loading} />}>
      {() => <OutputSnippetContent {...props} />}
    </BrowserOnly>
  );
}
