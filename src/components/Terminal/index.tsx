import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { Terminal as XTerm } from '@xterm/xterm';
import { vfsManager } from '../InteractiveCommand/vfsManager';
import { useSharedArrayBufferSupport } from '../SharedArrayBufferStatus';
import { Shell } from './shell/shell';
import { LineEditor } from './shell/lineEditor';
import { complete } from './shell/complete';
import { allDirectories, normalize, restore, snapshot, subscribeDirectories, writeFile } from './shell/filesystem';
import { loadFiles, loadHistory, saveFiles, saveHistory } from './shell/persist';
import { SAMPLE_FILES } from './shell/samples';
import FileTree from './FileTree';
import styles from './styles.module.css';

import '@xterm/xterm/css/xterm.css';

/** Reads the site's own theme tokens so the terminal matches the page. */
function readTheme(): Record<string, string> {
  const styleOf = getComputedStyle(document.documentElement);
  const token = (name: string, fallback: string) => styleOf.getPropertyValue(name).trim() || fallback;

  return {
    background: token('--occ-mono-bg', '#ffffff'),
    foreground: token('--occ-ink', '#1a1b26'),
    cursor: token('--occ-accent', '#2e7de9'),
    cursorAccent: token('--occ-mono-bg', '#ffffff'),
    selectionBackground: token('--occ-accent-soft', 'rgba(46,125,233,0.2)'),
  };
}

function download(name: string, content: Uint8Array): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/octet-stream' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Puts the stored files back, or the samples on a first visit. */
async function seedFiles(): Promise<void> {
  const stored = await loadFiles().catch(() => null);
  if (stored) {
    // Files the docs pages made earlier in this tab win over stored copies.
    restore({ files: { ...stored.files, ...vfsManager.getFiles() }, dirs: stored.dirs });
    return;
  }
  const encoder = new TextEncoder();
  for (const [name, content] of Object.entries(SAMPLE_FILES)) {
    if (!vfsManager.hasFile('/' + name)) writeFile('/' + name, encoder.encode(content));
  }
}

const WELCOME =
  '\x1b[1mocc\x1b[0m 0.10.0 and coreutils, compiled to WebAssembly and running in this tab. ' +
  'No server: your files stay in this browser. Type \x1b[1mhelp\x1b[0m for the tour, or start with';
const FIRST_COMMAND = 'occ scf water.xyz hf 3-21g';

/** Word-wraps text (which may hold colour codes) to the terminal's width. */
function wrap(text: string, columns: number): string {
  const lines: string[] = [];
  let line = '';
  let length = 0;
  for (const word of text.split(' ')) {
    const visible = word.replace(/\x1b\[[0-9;]*m/g, '').length;
    if (length > 0 && length + 1 + visible > columns) {
      lines.push(line);
      line = '';
      length = 0;
    }
    line += (length > 0 ? ' ' : '') + word;
    length += (length > 0 ? 1 : 0) + visible;
  }
  lines.push(line);
  return lines.join('\r\n');
}

// Keys a phone keyboard doesn't have, sent as the terminal would send them.
const MOBILE_KEYS: [string, string][] = [
  ['Tab', '\t'],
  ['Ctrl-C', '\x03'],
  ['↑', '\x1b[A'],
  ['↓', '\x1b[B'],
  ['←', '\x1b[D'],
  ['→', '\x1b[C'],
  ['|', '|'],
  ['-', '-'],
  ['~', '~'],
];

type Running = { line: string; startedAt: number } | null;

export default function Terminal(): React.ReactElement {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<XTerm | null>(null);
  const editorRef = useRef<LineEditor | null>(null);
  const shellRef = useRef<Shell | null>(null);
  const pickerRef = useRef<HTMLInputElement | null>(null);
  const pickResolve = useRef<((files: File[]) => void) | null>(null);
  const [files, setFiles] = useState<string[]>([]);
  const [dirs, setDirs] = useState<string[]>([]);
  const [running, setRunning] = useState<Running>(null);
  const [now, setNow] = useState(0);
  const support = useSharedArrayBufferSupport();

  useEffect(() => {
    const refresh = () => {
      setFiles(vfsManager.getFilePaths().sort());
      setDirs(allDirectories());
    };
    const unsubscribeFiles = vfsManager.subscribe(refresh);
    const unsubscribeDirs = subscribeDirectories(refresh);
    refresh();
    return () => {
      unsubscribeFiles();
      unsubscribeDirs();
    };
  }, []);

  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(timer);
  }, [running]);

  const pickFiles = useCallback(
    () =>
      new Promise<File[]>((resolve) => {
        const input = pickerRef.current;
        if (!input) return resolve([]);
        pickResolve.current?.([]);
        pickResolve.current = resolve;
        input.value = '';
        input.click();
      }),
    [],
  );

  const onPicked = (event: React.ChangeEvent<HTMLInputElement>) => {
    pickResolve.current?.(Array.from(event.target.files ?? []));
    pickResolve.current = null;
  };

  // Closing the picker without choosing fires `cancel`, not `change`.
  useEffect(() => {
    const input = pickerRef.current;
    if (!input) return;
    const onCancel = () => {
      pickResolve.current?.([]);
      pickResolve.current = null;
    };
    input.addEventListener('cancel', onCancel);
    return () => input.removeEventListener('cancel', onCancel);
  }, []);

  useEffect(() => {
    let disposed = false;
    let term: XTerm | null = null;
    let cleanup: (() => void) | null = null;

    void (async () => {
      const [{ Terminal: XTermCtor }, { FitAddon }] = await Promise.all([
        import('@xterm/xterm'),
        import('@xterm/addon-fit'),
        seedFiles(),
      ]);
      if (disposed || !hostRef.current) return;

      const narrow = window.matchMedia('(max-width: 768px)').matches;
      term = new XTermCtor({
        fontFamily: getComputedStyle(document.documentElement).getPropertyValue('--ifm-font-family-monospace').trim(),
        fontSize: narrow ? 12 : 13,
        lineHeight: 1.35,
        cursorBlink: true,
        scrollback: 5000,
        theme: readTheme(),
      });
      termRef.current = term;

      const fit = new FitAddon();
      term.loadAddon(fit);
      term.open(hostRef.current);
      fit.fit();

      // xterm parses writes asynchronously, so its cursor position lags; track
      // whether output ended a line ourselves.
      let atLineStart = true;
      const write = (text: string) => {
        if (!text) return;
        term?.write(text);
        if (text.endsWith('\x1b[2J') || text.endsWith('\x1b[3J')) {
          atLineStart = true;
          return;
        }
        // Trailing colour codes don't move the cursor.
        const visible = text.replace(/(\x1b\[[0-9;]*m)+$/, '');
        if (visible) atLineStart = /[\r\n]$/.test(visible);
      };
      const shell = new Shell({
        write,
        clear: () => write('\x1b[H\x1b[2J\x1b[3J'),
        columns: () => term?.cols ?? 80,
        history: () => editor.entries,
        download,
        pickFiles,
      });
      shellRef.current = shell;

      const prompt = () => {
        const mark = shell.status === 0 ? '\x1b[32m$' : '\x1b[31m$';
        return `\x1b[36m${shell.cwd}\x1b[0m ${mark}\x1b[0m `;
      };

      const editor: LineEditor = new LineEditor(
        {
          write,
          columns: () => term?.cols ?? 80,
          atLineStart: () => atLineStart,
          interrupt: () => shell.interrupt(),
          saveHistory,
          complete: (before, word) => complete(shell, before, word),
          submit: async (line) => {
            if (!line) {
              editor.writePrompt();
              return;
            }
            editor.setEnabled(false);
            setRunning({ line, startedAt: Date.now() });
            try {
              await shell.run(line);
            } catch (error) {
              write(`\x1b[91m${(error as Error).message}\x1b[0m\r\n`);
            }
            if (shell.status === 130) write('\x1b[90m^C\x1b[0m\r\n');
            setRunning(null);
            editor.setEnabled(true);
            editor.writePrompt();
          },
        },
        prompt,
        loadHistory(),
      );
      editorRef.current = editor;

      term.onData((data) => editor.handle(data));

      write(`${wrap(WELCOME, term.cols - 1)}\r\n\r\n  \x1b[36m${FIRST_COMMAND}\x1b[0m\r\n\r\n`);
      editor.writePrompt();
      term.focus();

      const resize = new ResizeObserver(() => fit.fit());
      resize.observe(hostRef.current);

      // Follow the site's light/dark toggle.
      const observer = new MutationObserver(() => {
        if (term) term.options.theme = readTheme();
      });
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

      // Save files a moment after they stop changing.
      let saveTimer: ReturnType<typeof setTimeout> | undefined;
      const scheduleSave = () => {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => {
          saveFiles(snapshot()).catch(() => {
            write('\r\n\x1b[93mCould not save files to browser storage (full or blocked).\x1b[0m\r\n');
          });
        }, 400);
      };
      const unsubscribeFiles = vfsManager.subscribe(scheduleSave);
      const unsubscribeDirs = subscribeDirectories(scheduleSave);

      const host = hostRef.current;
      const onDragOver = (event: DragEvent) => event.preventDefault();
      const onDrop = async (event: DragEvent) => {
        event.preventDefault();
        const dropped = Array.from(event.dataTransfer?.files ?? []);
        for (const file of dropped) {
          const bytes = new Uint8Array(await file.arrayBuffer());
          writeFile(normalize(file.name, shell.cwd), bytes);
        }
        if (dropped.length && !shell.busy) {
          editor.insert(dropped.map((file) => file.name.replace(/([\s'"\\$&|;<>*?#()`])/g, '\\$1')).join(' ') + ' ');
        }
      };
      host.addEventListener('dragover', onDragOver);
      host.addEventListener('drop', onDrop);

      cleanup = () => {
        clearTimeout(saveTimer);
        unsubscribeFiles();
        unsubscribeDirs();
        resize.disconnect();
        observer.disconnect();
        host.removeEventListener('dragover', onDragOver);
        host.removeEventListener('drop', onDrop);
        shell.interrupt();
      };
    })();

    return () => {
      disposed = true;
      cleanup?.();
      term?.dispose();
      termRef.current = null;
      editorRef.current = null;
      shellRef.current = null;
    };
  }, [pickFiles]);

  const send = (data: string) => {
    editorRef.current?.handle(data);
    termRef.current?.focus();
  };

  // Keeps the terminal's textarea focused, so a phone keyboard stays up.
  const keepFocus = (event: React.PointerEvent) => event.preventDefault();

  const upload = async () => {
    const shell = shellRef.current;
    const chosen = await pickFiles();
    for (const file of chosen) {
      writeFile(normalize(file.name, shell?.cwd ?? '/'), new Uint8Array(await file.arrayBuffer()));
    }
    termRef.current?.focus();
  };

  const elapsed = running ? Math.max(0, (now - running.startedAt) / 1000) : 0;

  return (
    <div className={styles.layout}>
      <div className={styles.main}>
        <div className={styles.terminal} ref={hostRef} />
        <div className={styles.bar}>
          {running ? (
            <span className={styles.status}>
              <span className={styles.pulse} aria-hidden="true" />
              <span className={styles.command}>{running.line}</span>
              <span className={styles.elapsed}>{elapsed.toFixed(1)} s</span>
            </span>
          ) : (
            <span className={styles.status}>
              Tab completes, ↑ recalls, Ctrl-R searches history
            </span>
          )}
          <div className={styles.keys}>
            {MOBILE_KEYS.map(([label, data]) => (
              <button
                key={label}
                type="button"
                className={styles.key}
                onPointerDown={keepFocus}
                onClick={() => send(data)}
              >
                {label}
              </button>
            ))}
          </div>
          {running && (
            <button type="button" className={styles.stop} onPointerDown={keepFocus} onClick={() => send('\x03')}>
              Stop
            </button>
          )}
        </div>
      </div>
      <aside className={styles.sidebar}>
        <div className={styles.sidebarHead}>
          Files
          <span className={styles.count}>{files.length}</span>
          <button type="button" className={styles.upload} onClick={upload}>
            Upload
          </button>
        </div>
        {support !== null && !support.isSupported && (
          <p className={styles.warning}>
            This browser doesn&apos;t provide SharedArrayBuffer, so <code>occ</code> can&apos;t run. The coreutils still
            work.
          </p>
        )}
        <div className={styles.treeWrap}>
          <FileTree paths={files} dirs={dirs} />
        </div>
        <p className={styles.hint}>Click a file to download it. Drop files on the terminal to add them.</p>
      </aside>
      <input ref={pickerRef} type="file" multiple hidden onChange={onPicked} />
    </div>
  );
}
