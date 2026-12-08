// Everything the shell can execute presents one interface: argv, stdin, an
// environment, a shared filesystem, an exit code.
//
// Two external implementations live here:
//   - WASI programs: uutils coreutils (a ~10MB multicall binary), grep and sed,
//     compiled to wasm32-wasip1 and run in wasi.worker.ts.
//   - occ: an Emscripten module with pthreads, run in static/occ-run-worker.js
//     (shared with the docs' live blocks). Its files are copied in and out.
// Builtins live in builtins.ts.

import { isDirectory, isFile, normalize, restore, snapshot } from './filesystem';
import { OCC_SUBCOMMANDS } from './complete';
import type { WasiRequest, WasiResponse } from './wasiProtocol';

export interface ExecContext {
  argv: string[];
  cwd: string;
  env: Record<string, string>;
  stdin: Uint8Array;
  /** False when stdout goes to a pipe or a file. */
  stdoutIsTerminal: boolean;
  write(chunk: Uint8Array | string): void;
  writeErr(chunk: Uint8Array | string): void;
  /** Aborts on Ctrl-C. */
  signal: AbortSignal;
}

export interface Program {
  run(ctx: ExecContext): Promise<number>;
}

const MULTICALL_URL = '/vendor/coreutils.wasm';

// Utilities uutils ships as their own binaries rather than in the multicall
// one, fetched the first time they're used.
const STANDALONE: Record<string, string> = {
  grep: '/vendor/grep.wasm',
  sed: '/vendor/sed.wasm',
};

// Colour when writing to the terminal, as most distros alias them.
const COLOURED = new Set(['ls', 'grep', 'dir', 'vdir']);

let worker: Worker | null = null;
let utilityList: Promise<string[]> | null = null;

function wasiWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('./wasi.worker.ts', import.meta.url), { type: 'module' });
  }
  return worker;
}

function killWorker(): void {
  worker?.terminate();
  worker = null;
}

/** Runs one WASI program to completion, or until the signal aborts. */
function runWasi(
  ctx: ExecContext,
  moduleUrl: string,
  argv: string[],
): Promise<{ code: number; stdout: Uint8Array }> {
  const fs = snapshot();
  const env = Object.entries(ctx.env).map(([key, value]) => `${key}=${value}`);
  const request: WasiRequest = {
    moduleUrl,
    argv,
    env,
    cwd: ctx.cwd,
    stdin: ctx.stdin,
    stdoutIsTerminal: ctx.stdoutIsTerminal,
    files: fs.files,
    dirs: fs.dirs,
  };

  return new Promise((resolve) => {
    const target = wasiWorker();

    const done = (code: number, stdout = new Uint8Array(0)) => {
      ctx.signal.removeEventListener('abort', onAbort);
      target.onmessage = null;
      target.onerror = null;
      resolve({ code, stdout });
    };

    function onAbort() {
      // There is no way to interrupt WebAssembly mid-run except to kill its
      // thread. The filesystem is left as it was before the command.
      killWorker();
      done(130);
    }

    target.onmessage = (event: MessageEvent<WasiResponse>) => {
      const message = event.data;
      if (message.type === 'stdout') ctx.write(message.data);
      else if (message.type === 'stderr') ctx.writeErr(message.data);
      else {
        restore({ files: message.files, dirs: message.dirs });
        done(message.code, message.stdout);
      }
    };

    target.onerror = (event) => {
      event.preventDefault();
      killWorker();
      ctx.writeErr(`${argv[0]}: ${event.message || 'worker failed'}\n`);
      done(1);
    };

    ctx.signal.addEventListener('abort', onAbort, { once: true });
    target.postMessage(request);
  });
}

/** The utilities in the multicall binary, read from the binary itself. */
export function coreutilsCommands(): Promise<string[]> {
  if (!utilityList) {
    const ctx: ExecContext = {
      argv: [],
      cwd: '/',
      env: {},
      stdin: new Uint8Array(0),
      stdoutIsTerminal: false,
      write: () => {},
      writeErr: () => {},
      signal: new AbortController().signal,
    };
    utilityList = runWasi(ctx, MULTICALL_URL, ['coreutils', '--list']).then(({ code, stdout }) => {
      if (code !== 0) {
        utilityList = null;
        return [];
      }
      return new TextDecoder()
        .decode(stdout)
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line && line !== '[' && line !== ']');
    });
  }
  return utilityList;
}

/** Every command name the WASI side can run. */
export async function wasiCommands(): Promise<string[]> {
  return [...Object.keys(STANDALONE), ...(await coreutilsCommands())];
}

// Commands whose path arguments may name things that don't exist yet.
const CREATES = new Set(['mkdir', 'touch', 'cp', 'mv', 'tee', 'ln', 'truncate', 'install', 'split', 'csplit', 'mktemp', 'mkfifo']);
// Commands whose arguments are text, never paths.
const TEXT_ONLY = new Set(['echo', 'printf', 'expr', 'test', 'seq', 'yes', 'factor', 'numfmt', 'date', 'sleep', 'basename', 'dirname']);
// Commands that act on "." when given no path.
const DEFAULTS_TO_CWD = new Set(['ls', 'dir', 'vdir', 'du']);

/**
 * wasi-libc in these binaries has no working directory of its own: every
 * relative path resolves against "/" (it ignores PWD, and a "." preopen
 * shadows "/" rather than sitting beside it). So when the shell is somewhere
 * else, arguments that name paths are made absolute before the program sees
 * them. Error messages then show absolute paths; that's the price.
 */
function resolvePathArgs(name: string, args: string[], cwd: string): string[] {
  if (cwd === '/' || TEXT_ONLY.has(name)) return args;
  let sawPath = false;
  const resolved = args.map((arg) => {
    if (arg.startsWith('-') || arg.startsWith('/') || arg === '') return arg;
    const absolute = normalize(arg, cwd);
    if (isFile(absolute) || isDirectory(absolute) || CREATES.has(name)) {
      sawPath = true;
      return absolute;
    }
    return arg;
  });
  if (!sawPath && DEFAULTS_TO_CWD.has(name)) resolved.push(cwd);
  return resolved;
}

export const wasiProgram: Program = {
  async run(ctx) {
    const [name, ...rest] = ctx.argv;
    let args = resolvePathArgs(name, rest, ctx.cwd);
    if (ctx.stdoutIsTerminal && COLOURED.has(name) && !args.some((a) => a.startsWith('--colo'))) {
      args = ['--color=auto', ...args];
    }

    const standalone = STANDALONE[name];
    // The multicall binary dispatches on argv[1]; standalone ones on argv[0].
    const argv = standalone ? [name, ...args] : ['coreutils', name, ...args];
    const { code, stdout } = await runWasi(ctx, standalone ?? MULTICALL_URL, argv);
    if (stdout.byteLength) ctx.write(stdout);
    return code;
  },
};

type OccMessage = {
  type: 'output' | 'error' | 'ready' | 'exit';
  text?: string;
  code?: number;
  files?: Record<string, Uint8Array>;
};

/**
 * occ's own top-level --help never returns in the 0.10.0 WebAssembly build
 * (subcommand help is fine), so the shell answers it.
 */
function occOverview(): string {
  const width = Math.max(...OCC_SUBCOMMANDS.map(([name]) => name.length)) + 2;
  return [
    'Usage: occ [OPTIONS] SUBCOMMAND [ARGS]',
    '',
    'Subcommands:',
    ...OCC_SUBCOMMANDS.map(([name, about]) => `  ${name.padEnd(width)}${about}`),
    '',
    "Options: --threads N, --verbosity 0-4, --version. 'occ SUBCOMMAND --help' for the rest.",
    "(This list comes from the shell: occ's own top-level --help hangs in this build.)",
    '',
  ].join('\n');
}

export const occProgram: Program = {
  run(ctx) {
    const args = ctx.argv.slice(1);
    if (args.length === 0 || (args.length === 1 && ['-h', '--help', '--help-all'].includes(args[0]))) {
      ctx.write(occOverview());
      return Promise.resolve(args.length === 0 ? 1 : 0);
    }

    return new Promise<number>((resolve) => {
      const before = snapshot();
      const occ = new Worker('/occ-run-worker.js', { type: 'module' });
      let settled = false;

      const finish = (code: number) => {
        if (settled) return;
        settled = true;
        occ.terminate();
        ctx.signal.removeEventListener('abort', onAbort);
        resolve(code);
      };

      function onAbort() {
        finish(130);
      }

      occ.onmessage = (event: MessageEvent<OccMessage>) => {
        const { type, text, code, files } = event.data;
        if (type === 'output') ctx.write(text + '\n');
        else if (type === 'error') ctx.writeErr(text + '\n');
        else if (type === 'exit') {
          // The worker sends back occ's whole filesystem; restore() keeps
          // only the user's files, so deletions come through too. Empty
          // directories aren't sent back, so keep the ones we had.
          if (files && Object.keys(files).length > 0) restore({ files, dirs: before.dirs });
          finish(code ?? 0);
        }
      };

      occ.onerror = (event) => {
        ctx.writeErr(`occ: ${event.message || 'worker failed to start'}\n`);
        finish(1);
      };

      ctx.signal.addEventListener('abort', onAbort, { once: true });
      occ.postMessage({
        args: ctx.argv.slice(1),
        cwd: ctx.cwd,
        dirs: before.dirs,
        files: before.files,
      });
    });
  },
};
