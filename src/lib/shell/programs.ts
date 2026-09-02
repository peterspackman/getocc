// Everything the shell can execute presents the same interface, so the shell
// itself has one dispatch path and one filesystem.
//
// Two implementations today:
//   - WASI programs: uutils compiled to wasm32-wasip1, run through
//     browser_wasi_shim. `coreutils.wasm` is a multicall binary holding ~60
//     utilities; grep and sed are separate binaries, fetched on first use.
//   - occ: an Emscripten module, so it needs its own worker and its files
//     copied in and out (see occProgram.ts).
//
// If occ ever ships a wasm32-wasip1 build it becomes an ordinary WASI program
// here and the second implementation can go.

import {
  ConsoleStdout,
  Directory,
  File,
  OpenFile,
  PreopenDirectory,
  WASI,
  type Fd,
  type Inode,
} from '@bjorn3/browser_wasi_shim';
import { resolveDirectory } from './filesystem';

export interface ExecContext {
  argv: string[];
  cwd: string;
  stdin: Uint8Array;
  /** The shared filesystem tree; programs read and write it in place. */
  root: Directory;
  write(chunk: Uint8Array): void;
  writeErr(chunk: Uint8Array): void;
  /** Aborts when the user interrupts, so long jobs can bail out. */
  signal: AbortSignal;
}

export interface Program {
  run(ctx: ExecContext): Promise<number>;
}

const MULTICALL_URL = '/vendor/coreutils.wasm';

// Utilities uutils builds as their own binaries rather than into the multicall
// one. Each is a few hundred KB gzipped and only fetched when first used.
const STANDALONE: Record<string, string> = {
  grep: '/vendor/grep.wasm',
  sed: '/vendor/sed.wasm',
};

const modules = new Map<string, Promise<WebAssembly.Module>>();
let utilityList: string[] | null = null;

function loadModule(url: string): Promise<WebAssembly.Module> {
  let pending = modules.get(url);
  if (!pending) {
    pending = WebAssembly.compileStreaming(fetch(url)).catch((error: Error) => {
      modules.delete(url);
      throw new Error(`could not load ${url.split('/').pop()} — ${error.message}`);
    });
    modules.set(url, pending);
  }
  return pending;
}

// Instantiation must be async: browsers refuse synchronous `new
// WebAssembly.Instance` on the main thread for modules over 8MB, and the
// coreutils multicall binary is about 10MB.
async function runWasi(module: WebAssembly.Module, argv: string[], fds: Fd[]): Promise<number> {
  const wasi = new WASI(argv, [], fds);
  const instance = await WebAssembly.instantiate(module, {
    wasi_snapshot_preview1: wasi.wasiImport,
  });
  return wasi.start(instance as never);
}

/**
 * The utilities the multicall binary provides, read from the binary itself
 * rather than hard-coded, so bumping the version can't leave a stale list.
 */
export async function coreutilsCommands(): Promise<string[]> {
  if (utilityList) return utilityList;
  const module = await loadModule(MULTICALL_URL);
  let text = '';
  const decoder = new TextDecoder();
  await runWasi(module, ['coreutils', '--list'], [
    new OpenFile(new File([])),
    new ConsoleStdout((chunk) => {
      text += decoder.decode(chunk, { stream: true });
    }),
    new ConsoleStdout(() => {}),
  ]);
  utilityList = text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && line !== '[' && line !== ']');
  return utilityList;
}

/** Every command name the WASI side can run. */
export async function wasiCommands(): Promise<string[]> {
  return [...Object.keys(STANDALONE), ...(await coreutilsCommands())];
}

export const wasiProgram: Program = {
  async run(ctx) {
    const name = ctx.argv[0];
    const standalone = STANDALONE[name];
    const module = await loadModule(standalone ?? MULTICALL_URL);
    const cwdDir = resolveDirectory(ctx.root, ctx.cwd) ?? ctx.root;

    // "." and "/" wrap the same Maps, so relative and absolute paths both
    // resolve against the one tree.
    const fds: Fd[] = [
      new OpenFile(new File(ctx.stdin)),
      new ConsoleStdout((chunk) => ctx.write(chunk)),
      new ConsoleStdout((chunk) => ctx.writeErr(chunk)),
      new PreopenDirectory('/', ctx.root.contents as Map<string, Inode>),
      new PreopenDirectory('.', cwdDir.contents as Map<string, Inode>),
    ];

    // The multicall binary dispatches on argv[1]; standalone ones are argv[0].
    const argv = standalone ? ctx.argv : ['coreutils', ...ctx.argv];

    try {
      return await runWasi(module, argv, fds);
    } catch (error) {
      ctx.writeErr(new TextEncoder().encode(`${name}: ${(error as Error).message}\n`));
      return 1;
    }
  },
};
