// occ as a program the shell can execute. It is an Emscripten module rather
// than a WASI one, so it runs in its own worker with its filesystem copied in
// and out — but from the shell's side it behaves like any other command.

import { Directory, File, type Inode } from '@bjorn3/browser_wasi_shim';
import type { ExecContext, Program } from './programs';
import { isSystemPath } from './systemPaths';

type RunWorkerMessage = {
  type: 'output' | 'error' | 'ready' | 'exit';
  text?: string;
  code?: number;
  files?: Record<string, Uint8Array>;
};

function flatten(dir: Directory, prefix: string, out: Record<string, Uint8Array>): void {
  for (const [name, entry] of dir.contents) {
    const path = prefix === '/' ? '/' + name : `${prefix}/${name}`;
    if (entry instanceof Directory) flatten(entry, path, out);
    else if (entry instanceof File) out[path] = entry.data;
  }
}

function writeInto(root: Directory, path: string, content: Uint8Array): void {
  const parts = path.split('/').filter(Boolean);
  const name = parts.pop();
  if (!name) return;
  let dir = root;
  for (const part of parts) {
    let next = dir.contents.get(part);
    if (!(next instanceof Directory)) {
      next = new Directory(new Map<string, Inode>());
      dir.contents.set(part, next);
    }
    dir = next as Directory;
  }
  dir.contents.set(name, new File(content));
}

export const occ: Program = {
  run(ctx) {
    return new Promise<number>((resolve) => {
      const files: Record<string, Uint8Array> = {};
      flatten(ctx.root, '/', files);

      const worker = new Worker('/occ-run-worker.js', { type: 'module' });
      const encoder = new TextEncoder();
      let settled = false;

      const finish = (code: number) => {
        if (settled) return;
        settled = true;
        worker.terminate();
        ctx.signal.removeEventListener('abort', onAbort);
        resolve(code);
      };

      function onAbort() {
        finish(130);
      }
      ctx.signal.addEventListener('abort', onAbort, { once: true });

      worker.onmessage = (event: MessageEvent<RunWorkerMessage>) => {
        const { type, text, code, files: produced } = event.data;

        if (type === 'output') {
          ctx.write(encoder.encode(text + '\n'));
          return;
        }
        if (type === 'error') {
          ctx.writeErr(encoder.encode(text + '\n'));
          return;
        }
        if (type !== 'exit') return;

        if (produced) {
          const kept: Record<string, Uint8Array> = {};
          for (const [path, content] of Object.entries(produced)) {
            if (!isSystemPath(path)) kept[path] = content;
          }
          // occ's filesystem is authoritative for this run: drop anything it
          // removed, then write back what it produced.
          for (const path of Object.keys(files)) {
            if (!(path in kept)) {
              const parts = path.split('/').filter(Boolean);
              const name = parts.pop();
              let dir: Directory | undefined = ctx.root;
              for (const part of parts) {
                const next: Inode | undefined = dir?.contents.get(part);
                dir = next instanceof Directory ? next : undefined;
              }
              if (dir && name) dir.contents.delete(name);
            }
          }
          for (const [path, content] of Object.entries(kept)) {
            writeInto(ctx.root, path, content);
          }
        }

        finish(code ?? 0);
      };

      worker.onerror = (event) => {
        ctx.writeErr(encoder.encode(`occ: ${event.message || 'worker failed to start'}\n`));
        finish(1);
      };

      worker.postMessage({
        command: ctx.argv.slice(1).join(' '),
        cwd: ctx.cwd,
        files,
      });
    });
  },
};
