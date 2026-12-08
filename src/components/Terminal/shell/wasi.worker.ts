/// <reference lib="webworker" />
// Runs one WASI program (uutils coreutils, grep, sed) at a time, off the main
// thread. browser_wasi_shim implements `sleep` as a busy loop and programs like
// `yes` never return, so on the main thread either would freeze the tab; here
// the shell can simply terminate the worker on Ctrl-C.
//
// The filesystem arrives as a plain snapshot, is turned into a WASI tree for
// the run, and goes back as a snapshot when the program exits.

import {
  ConsoleStdout,
  Directory,
  File,
  OpenDirectory,
  OpenFile,
  PreopenDirectory,
  WASI,
  type Fd,
  type Inode,
} from '@bjorn3/browser_wasi_shim';
import type { WasiRequest, WasiResponse } from './wasiProtocol';

// browser_wasi_shim reads directory entry N from the live Map, so deleting
// while listing (as `rm -r` does) shifts the rest down and skips one; rm then
// fails with "Directory not empty". List from a copy taken when a listing
// starts (cookie 0) instead.
type ReaddirSingle = (this: unknown, cookie: bigint) => unknown;
const listings = new WeakMap<object, Map<string, Inode>>();
const proto = OpenDirectory.prototype as unknown as { fd_readdir_single: ReaddirSingle };
const readdirSingle = proto.fd_readdir_single;
proto.fd_readdir_single = function (this: { dir: Directory }, cookie: bigint) {
  if (cookie < 2n) {
    listings.set(this, new Map(this.dir.contents));
    return readdirSingle.call(this, cookie);
  }
  const contents = listings.get(this) ?? new Map(this.dir.contents);
  return readdirSingle.call({ dir: { contents } }, cookie);
};

const modules = new Map<string, Promise<WebAssembly.Module>>();

function loadModule(url: string): Promise<WebAssembly.Module> {
  let pending = modules.get(url);
  if (!pending) {
    pending = WebAssembly.compileStreaming(fetch(url)).catch((error: Error) => {
      modules.delete(url);
      throw new Error(`could not load ${url.split('/').pop()}: ${error.message}`);
    });
    modules.set(url, pending);
  }
  return pending;
}

function ensureDirectory(root: Directory, path: string): Directory {
  let dir = root;
  for (const part of path.split('/').filter(Boolean)) {
    let next = dir.contents.get(part);
    if (!(next instanceof Directory)) {
      next = new Directory(new Map<string, Inode>());
      dir.contents.set(part, next);
    }
    dir = next as Directory;
  }
  return dir;
}

function buildTree(files: Record<string, Uint8Array>, dirs: string[]): Directory {
  const root = new Directory(new Map<string, Inode>());
  for (const dir of dirs) ensureDirectory(root, dir);
  for (const [path, content] of Object.entries(files)) {
    const at = path.lastIndexOf('/');
    ensureDirectory(root, path.slice(0, at)).contents.set(path.slice(at + 1), new File(content));
  }
  return root;
}

/** Back to a snapshot. Every directory is listed, so empty ones survive. */
function flatten(
  dir: Directory,
  prefix: string,
  files: Record<string, Uint8Array>,
  dirs: string[],
): void {
  for (const [name, entry] of dir.contents) {
    const path = prefix === '/' ? '/' + name : `${prefix}/${name}`;
    if (entry instanceof Directory) {
      dirs.push(path);
      flatten(entry, path, files, dirs);
    } else if (entry instanceof File) {
      files[path] = entry.data;
    }
  }
}

function post(message: WasiResponse, transfer: Transferable[] = []): void {
  (self as unknown as DedicatedWorkerGlobalScope).postMessage(message, transfer);
}

async function run(request: WasiRequest): Promise<void> {
  const root = buildTree(request.files, request.dirs);
  ensureDirectory(root, request.cwd);

  // A piped or redirected stdout is a regular file, so programs see no tty
  // and print one name per line, without colour, as they would in a pipe.
  const captured = new File(new Uint8Array(0));
  const stdout: Fd = request.stdoutIsTerminal
    ? new ConsoleStdout((chunk) => post({ type: 'stdout', data: chunk }))
    : new OpenFile(captured);

  // One preopen. wasi-libc resolves relative paths against "/" whatever the
  // shell's working directory is, so the shell passes absolute paths when
  // it matters (see resolvePathArgs in programs.ts).
  const fds: Fd[] = [
    new OpenFile(new File(request.stdin)),
    stdout,
    new ConsoleStdout((chunk) => post({ type: 'stderr', data: chunk })),
    new PreopenDirectory('/', root.contents as Map<string, Inode>),
  ];

  let code: number;
  try {
    const module = await loadModule(request.moduleUrl);
    const wasi = new WASI(request.argv, request.env, fds);
    // Instantiation has to be async: browsers refuse a synchronous
    // WebAssembly.Instance over 8MB, and coreutils is about 10MB.
    const instance = await WebAssembly.instantiate(module, {
      wasi_snapshot_preview1: wasi.wasiImport,
    });
    code = wasi.start(instance as never);
  } catch (error) {
    const name = request.argv[request.argv[0] === 'coreutils' ? 1 : 0];
    const message = new TextEncoder().encode(`${name}: ${(error as Error).message}\n`);
    post({ type: 'stderr', data: message });
    code = 1;
  }

  const files: Record<string, Uint8Array> = {};
  const dirs: string[] = [];
  flatten(root, '/', files, dirs);
  post({ type: 'exit', code, files, dirs, stdout: captured.data });
}

self.onmessage = (event: MessageEvent<WasiRequest>) => {
  void run(event.data);
};
