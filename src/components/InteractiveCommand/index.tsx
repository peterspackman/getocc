import React, { useEffect, useRef, useState } from 'react';
import BrowserOnly from '@docusaurus/BrowserOnly';
import clsx from 'clsx';
import { vfsManager } from './vfsManager';
import { setCommandOutput } from '../OutputSnippet/commandOutputs';
import { useSharedArrayBufferSupport } from '../SharedArrayBufferStatus';
import { Cell, CellHeader, CellActions, CellButton, CellFooter, Chip } from '../Cell';
import { isSystemPath } from '@site/src/lib/shell/systemPaths';
import styles from './styles.module.css';

// Messages posted back by static/occ-run-worker.js
type RunWorkerMessage = {
  type: 'output' | 'error' | 'ready' | 'exit';
  text?: string;
  code?: number;
  files?: Record<string, Uint8Array>;
};

type HighlightTone = 'highlight' | 'info' | 'success' | 'warning' | 'error';

interface HighlightPattern {
  pattern: string | RegExp;
  className?: HighlightTone;
  label?: string;
}

interface InteractiveCommandProps {
  /** Register the output under this id so <OutputSnippet commandId=…> can quote it. */
  id?: string;
  command: string;
  /** Files written into the shared filesystem before the command runs. */
  inputFiles?: Record<string, string>;
  /** Files the command should produce; listed until it has actually run. */
  expectedOutputs?: string[];
  maxHeight?: string;
  highlights?: HighlightPattern[];
}

type RunState =
  | { kind: 'idle' }
  | { kind: 'running'; startedAt: number }
  | { kind: 'done'; ms: number; code: number }
  | { kind: 'stopped'; ms: number }
  | { kind: 'failed'; message: string };

function formatSeconds(ms: number): string {
  return `${(ms / 1000).toFixed(ms < 10_000 ? 2 : 1)} s`;
}

function displayName(path: string): string {
  return path.startsWith('/') ? path.slice(1) : path;
}

const TONE_CLASS: Record<HighlightTone, string> = {
  highlight: styles.highlight,
  info: styles.info,
  success: styles.success,
  warning: styles.warning,
  error: styles.error,
};

function highlightLine(line: string, highlights: HighlightPattern[]): React.ReactNode[] {
  let segments: React.ReactNode[] = [line];
  highlights.forEach((highlight, hi) => {
    const source = highlight.pattern;
    const regex =
      typeof source === 'string'
        ? new RegExp(source, 'g')
        : new RegExp(source.source, source.flags.includes('g') ? source.flags : `${source.flags}g`);
    segments = segments.flatMap((segment, si) => {
      if (typeof segment !== 'string') return [segment];
      const out: React.ReactNode[] = [];
      let last = 0;
      for (const match of segment.matchAll(regex)) {
        const index = match.index ?? 0;
        if (match[0].length === 0) continue;
        if (index > last) out.push(segment.slice(last, index));
        out.push(
          <mark
            key={`${hi}-${si}-${index}`}
            className={clsx(styles.mark, TONE_CLASS[highlight.className ?? 'highlight'])}
            title={highlight.label}
          >
            {match[0]}
          </mark>,
        );
        last = index + match[0].length;
      }
      if (last < segment.length) out.push(segment.slice(last));
      return out;
    });
  });
  return segments;
}

function renderOutput(output: string, highlights: HighlightPattern[]): React.ReactNode {
  if (highlights.length === 0) return output;
  const lines = output.split('\n');
  return lines.map((line, i) => (
    <React.Fragment key={i}>
      {highlightLine(line, highlights)}
      {i < lines.length - 1 ? '\n' : null}
    </React.Fragment>
  ));
}

function InteractiveCommandContent({
  id,
  command,
  inputFiles = {},
  expectedOutputs = [],
  maxHeight = '420px',
  highlights = [],
}: InteractiveCommandProps): React.ReactElement {
  const [editedCommand, setEditedCommand] = useState(command);
  const [output, setOutput] = useState('');
  const [state, setState] = useState<RunState>({ kind: 'idle' });
  const [produced, setProduced] = useState<Record<string, Uint8Array>>({});
  const [collapsed, setCollapsed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(0);
  const workerRef = useRef<Worker | null>(null);
  const outputRef = useRef<HTMLPreElement | null>(null);
  const support = useSharedArrayBufferSupport();

  const running = state.kind === 'running';
  const unsupported = support !== null && !support.isSupported;

  // Live elapsed time while a command runs
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(timer);
  }, [running]);

  useEffect(() => {
    if (outputRef.current && !collapsed) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [output, collapsed]);

  useEffect(() => {
    if (id && output) setCommandOutput(id, output);
  }, [id, output]);

  // Don't leave a worker running if the page navigates away mid-command
  useEffect(() => () => workerRef.current?.terminate(), []);

  const run = () => {
    const parts = editedCommand.trim().split(/\s+/);
    if (parts[0] !== 'occ') {
      setState({ kind: 'failed', message: 'Command must start with "occ"' });
      return;
    }

    const startedAt = Date.now();
    setOutput('');
    setProduced({});
    setCollapsed(false);
    setNow(startedAt);
    setState({ kind: 'running', startedAt });

    // Everything already in the shared filesystem, plus this block's own inputs
    const files = vfsManager.getFiles();
    const encoder = new TextEncoder();
    for (const [name, content] of Object.entries(inputFiles)) {
      files['/' + name] = encoder.encode(content);
    }
    const before = new Set(Object.keys(files));

    const worker = new Worker('/occ-run-worker.js', { type: 'module' });
    workerRef.current = worker;
    const finish = () => {
      worker.terminate();
      workerRef.current = null;
    };

    worker.onmessage = (e: MessageEvent<RunWorkerMessage>) => {
      const { type, text, code, files: outputFiles } = e.data;
      if (type === 'output' || type === 'error') {
        setOutput((prev) => prev + text + '\n');
        return;
      }
      if (type !== 'exit') return;

      if (outputFiles) {
        const kept: Record<string, Uint8Array> = {};
        const fresh: Record<string, Uint8Array> = {};
        for (const [path, content] of Object.entries(outputFiles)) {
          if (isSystemPath(path)) continue;
          kept[path] = content;
          if (!before.has(path)) fresh[path] = content;
        }
        vfsManager.addFiles(kept);
        setProduced(fresh);
      }
      finish();
      setState({ kind: 'done', ms: Date.now() - startedAt, code: code ?? 0 });
    };

    worker.onerror = (err) => {
      finish();
      setState({ kind: 'failed', message: err.message || 'The worker failed to start' });
    };

    worker.postMessage({ command: parts.slice(1).join(' '), cwd: '/', files });
  };

  const stop = () => {
    if (state.kind !== 'running') return;
    workerRef.current?.terminate();
    workerRef.current = null;
    setState({ kind: 'stopped', ms: Date.now() - state.startedAt });
  };

  const copy = () => {
    navigator.clipboard.writeText(editedCommand).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  const download = (path: string) => {
    const content = produced[path];
    if (!content) return;
    const url = URL.createObjectURL(new Blob([content], { type: 'application/octet-stream' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = path.split('/').pop() || 'download';
    a.click();
    URL.revokeObjectURL(url);
  };

  const status = ((): { tone: 'ok' | 'busy' | 'warn' | 'bad'; text: string; title?: string } => {
    if (unsupported) {
      return {
        tone: 'bad',
        text: "Can't run here — this browser doesn't provide SharedArrayBuffer",
        title:
          'OCC needs shared memory, which browsers only enable on cross-origin isolated pages. Current Chrome, Firefox, Safari and Edge all support it.',
      };
    }
    switch (state.kind) {
      case 'idle':
        return {
          tone: 'ok',
          text: 'Ready',
          title: 'Runs in a web worker in this tab. Nothing is uploaded.',
        };
      case 'running':
        return { tone: 'busy', text: `Running · ${formatSeconds(Math.max(0, now - state.startedAt))}` };
      case 'done':
        return state.code === 0
          ? { tone: 'ok', text: `Done · ${formatSeconds(state.ms)}` }
          : { tone: 'bad', text: `Exited with code ${state.code} · ${formatSeconds(state.ms)}` };
      case 'stopped':
        return { tone: 'warn', text: `Stopped · ${formatSeconds(state.ms)}` };
      case 'failed':
        return { tone: 'bad', text: state.message };
    }
  })();

  const toneClass = {
    ok: styles.toneOk,
    busy: styles.toneBusy,
    warn: styles.toneWarn,
    bad: styles.toneBad,
  }[status.tone];

  const inputs = Object.keys(inputFiles);
  const producedPaths = Object.keys(produced);
  // Files written into subdirectories (elat/cg dimer caches, say) can run to hundreds:
  // list top-level files individually and each directory as one chip.
  const topLevelPaths = producedPaths.filter((path) => !displayName(path).includes('/'));
  const producedDirs = new Map<string, number>();
  for (const path of producedPaths) {
    const name = displayName(path);
    const slash = name.indexOf('/');
    if (slash < 0) continue;
    const dir = name.slice(0, slash + 1);
    producedDirs.set(dir, (producedDirs.get(dir) ?? 0) + 1);
  }
  const showExpected = producedPaths.length === 0 && expectedOutputs.length > 0;
  const showFiles = inputs.length > 0 || producedPaths.length > 0 || showExpected;

  return (
    <Cell className={styles.cell}>
      <CellHeader className={styles.header}>
        <span className={styles.prompt} aria-hidden="true">
          $
        </span>
        <input
          className={styles.command}
          value={editedCommand}
          onChange={(e) => setEditedCommand(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !running) {
              e.preventDefault();
              run();
            } else if (e.key === 'Escape') {
              setEditedCommand(command);
            }
          }}
          spellCheck={false}
          autoComplete="off"
          aria-label="Command to run"
        />
        <CellActions>
          {editedCommand !== command && (
            <CellButton onClick={() => setEditedCommand(command)} title="Restore the original command">
              Reset
            </CellButton>
          )}
          <CellButton onClick={copy} title="Copy the command">
            {copied ? 'Copied' : 'Copy'}
          </CellButton>
          {running ? (
            <CellButton variant="danger" onClick={stop}>
              Stop
            </CellButton>
          ) : (
            <CellButton variant="primary" onClick={run} disabled={unsupported} title="Run in your browser">
              Run
            </CellButton>
          )}
        </CellActions>
        <div className={clsx(styles.progress, running && styles.progressActive)} aria-hidden="true" />
      </CellHeader>

      {output && !collapsed && (
        <pre ref={outputRef} className={styles.output} style={{ maxHeight }}>
          {renderOutput(output, highlights)}
        </pre>
      )}

      <CellFooter className={styles.footer}>
        <span className={clsx(styles.status, toneClass)} title={status.title} role="status">
          <span className={styles.dot} aria-hidden="true" />
          {status.text}
        </span>
        {showFiles && (
          <span className={styles.files}>
            {inputs.map((name) => (
              <Chip key={name} title="Input file">
                {name}
              </Chip>
            ))}
            {inputs.length > 0 && (producedPaths.length > 0 || showExpected) && (
              <span className={styles.arrow} aria-hidden="true">
                →
              </span>
            )}
            {topLevelPaths.map((path) => (
              <Chip key={path} onClick={() => download(path)} title="Download">
                {displayName(path)} <span aria-hidden="true">↓</span>
              </Chip>
            ))}
            {[...producedDirs].map(([dir, count]) => (
              <Chip key={dir} muted title="Kept in the in-browser filesystem for later commands">
                {dir} ({count} {count === 1 ? 'file' : 'files'})
              </Chip>
            ))}
            {showExpected &&
              expectedOutputs.map((name) => (
                <Chip key={name} muted title="Produced when the command runs">
                  {name}
                </Chip>
              ))}
          </span>
        )}
        {output && (
          <button type="button" className={styles.toggle} onClick={() => setCollapsed((c) => !c)}>
            {collapsed ? 'Show output' : 'Hide output'}
          </button>
        )}
      </CellFooter>
    </Cell>
  );
}

// Client-only: uses Worker, SharedArrayBuffer and the in-memory filesystem
export default function InteractiveCommand(props: InteractiveCommandProps): React.ReactElement {
  return (
    <BrowserOnly fallback={<div className={styles.loading}>Loading…</div>}>
      {() => <InteractiveCommandContent {...props} />}
    </BrowserOnly>
  );
}
