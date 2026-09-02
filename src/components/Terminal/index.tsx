import React, { useEffect, useRef, useState } from 'react';
import type { Terminal as XTerm } from '@xterm/xterm';
import { vfsManager } from '../InteractiveCommand/vfsManager';
import { useSharedArrayBufferSupport } from '../SharedArrayBufferStatus';
import { Shell } from '@site/src/lib/shell/shell';
import { LineEditor } from '@site/src/lib/shell/lineEditor';
import { normalize } from '@site/src/lib/shell/filesystem';
import { SAMPLE_FILES } from '@site/src/lib/shell/samples';
import FileTree from './FileTree';
import styles from './styles.module.css';

import '@xterm/xterm/css/xterm.css';

/** Reads the site's own theme tokens so the terminal matches the page. */
function readTheme(): Record<string, string> {
  const styleOf = getComputedStyle(document.documentElement);
  const token = (name: string, fallback: string) =>
    styleOf.getPropertyValue(name).trim() || fallback;

  return {
    background: token('--occ-mono-bg', '#ffffff'),
    foreground: token('--occ-ink', '#1a1b26'),
    cursor: token('--occ-accent', '#2e7de9'),
    selectionBackground: token('--occ-accent-soft', 'rgba(46,125,233,0.2)'),
  };
}

export default function Terminal(): React.ReactElement {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<XTerm | null>(null);
  const [files, setFiles] = useState<string[]>([]);
  const support = useSharedArrayBufferSupport();

  useEffect(() => {
    const unsubscribe = vfsManager.subscribe(() => setFiles(vfsManager.getFilePaths().sort()));
    setFiles(vfsManager.getFilePaths().sort());
    return unsubscribe;
  }, []);

  useEffect(() => {
    let disposed = false;
    let term: XTerm | null = null;
    let cleanup: (() => void) | null = null;

    void (async () => {
      const [{ Terminal: XTermCtor }, { FitAddon }] = await Promise.all([
        import('@xterm/xterm'),
        import('@xterm/addon-fit'),
      ]);
      if (disposed || !hostRef.current) return;

      // Seed the samples the docs refer to, without clobbering a user's edits.
      const encoder = new TextEncoder();
      for (const [name, content] of Object.entries(SAMPLE_FILES)) {
        if (!vfsManager.hasFile('/' + name)) {
          vfsManager.writeFile('/' + name, encoder.encode(content));
        }
      }

      term = new XTermCtor({
        fontFamily: getComputedStyle(document.documentElement)
          .getPropertyValue('--ifm-font-family-monospace')
          .trim(),
        fontSize: 13,
        lineHeight: 1.35,
        cursorBlink: true,
        convertEol: false,
        theme: readTheme(),
      });
      termRef.current = term;

      const fit = new FitAddon();
      term.loadAddon(fit);
      term.open(hostRef.current);
      fit.fit();

      const shell = new Shell({
        write: (text) => term?.write(text),
        clear: () => term?.clear(),
      });

      const prompt = () => `\x1b[36m${shell.cwd}\x1b[0m \x1b[32m$\x1b[0m `;

      const editor = new LineEditor(
        {
          write: (data) => term?.write(data),
          clear: () => term?.clear(),
          interrupt: () => shell.interrupt(),
          submit: async (line) => {
            if (!line) {
              editor.writePrompt();
              return;
            }
            editor.setEnabled(false);
            try {
              await shell.run(line);
            } catch (error) {
              term?.write(`\x1b[91m${(error as Error).message}\x1b[0m\r\n`);
            }
            editor.setEnabled(true);
            editor.writePrompt();
          },
          complete: async (word, isCommand) => {
            if (isCommand) {
              const names = await shell.commandNames();
              return names.filter((name) => name.startsWith(word));
            }
            const at = word.lastIndexOf('/');
            const dir = at === -1 ? shell.cwd : normalize(word.slice(0, at + 1), shell.cwd);
            const stem = word.slice(at + 1);
            const prefix = at === -1 ? '' : word.slice(0, at + 1);
            const seen = new Set<string>();
            for (const path of vfsManager.getFilePaths()) {
              if (!path.startsWith(dir === '/' ? '/' : dir + '/')) continue;
              const rest = path.slice(dir === '/' ? 1 : dir.length + 1);
              const segment = rest.split('/')[0];
              const isDir = rest.includes('/');
              if (segment.startsWith(stem)) seen.add(prefix + segment + (isDir ? '/' : ''));
            }
            return [...seen].sort();
          },
        },
        prompt,
      );

      term.onData((data) => editor.handle(data));

      term.writeln('\x1b[1mOCC\x1b[0m — quantum chemistry in your browser.');
      term.writeln('\x1b[90mType \x1b[0mhelp\x1b[90m to get started, or run \x1b[0mocc scf water.xyz b3lyp def2-svp\x1b[90m.\x1b[0m');
      term.writeln('');
      editor.writePrompt();

      const onResize = () => fit.fit();
      window.addEventListener('resize', onResize);

      // Follow the site's light/dark toggle.
      const observer = new MutationObserver(() => {
        if (term) term.options.theme = readTheme();
      });
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme'],
      });

      const host = hostRef.current;
      const onDragOver = (event: DragEvent) => event.preventDefault();
      const onDrop = async (event: DragEvent) => {
        event.preventDefault();
        const dropped = Array.from(event.dataTransfer?.files ?? []);
        for (const file of dropped) {
          const bytes = new Uint8Array(await file.arrayBuffer());
          vfsManager.writeFile(normalize(file.name, shell.cwd), bytes);
          term?.write(`\r\n\x1b[90madded \x1b[0m${file.name}\x1b[90m (${bytes.length} bytes)\x1b[0m\r\n`);
        }
        if (dropped.length) editor.writePrompt();
      };
      host.addEventListener('dragover', onDragOver);
      host.addEventListener('drop', onDrop);

      cleanup = () => {
        window.removeEventListener('resize', onResize);
        host.removeEventListener('dragover', onDragOver);
        host.removeEventListener('drop', onDrop);
        observer.disconnect();
      };
    })();

    return () => {
      disposed = true;
      cleanup?.();
      term?.dispose();
      termRef.current = null;
    };
  }, []);

  return (
    <div className={styles.layout}>
      <div className={styles.terminal} ref={hostRef} />
      <aside className={styles.sidebar}>
        <div className={styles.sidebarHead}>
          Files
          <span className={styles.count}>{files.length}</span>
        </div>
        {support !== null && !support.isSupported && (
          <p className={styles.warning}>
            This browser doesn&apos;t provide SharedArrayBuffer, so <code>occ</code> can&apos;t
            run. The coreutils still work.
          </p>
        )}
        <div className={styles.treeWrap}>
          <FileTree paths={files} />
        </div>
        <p className={styles.hint}>Click a file to download it, or drop one on the terminal.</p>
      </aside>
    </div>
  );
}
