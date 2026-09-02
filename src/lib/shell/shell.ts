// The shell: resolves a command line to programs, wires pipes and redirection
// between them, and keeps the working directory. Programs themselves live in
// programs.ts / occProgram.ts.

import { Directory, File, type Inode } from '@bjorn3/browser_wasi_shim';
import { buildTree, commitTree, dirname, normalize, resolveDirectory } from './filesystem';
import { occ } from './occProgram';
import { wasiCommands, wasiProgram, type ExecContext, type Program } from './programs';
import { ParseError, tokenize, type Pipeline, type Stage } from './tokenize';

export interface ShellIO {
  write(text: string): void;
  clear(): void;
}

const BUILTINS = ['cd', 'pwd', 'clear', 'help', 'exit'] as const;

const HELP = `OCC runs in your browser, with GNU-style coreutils alongside it.

  occ <args>       run OCC — try 'occ scf water.xyz b3lyp def2-svp'
  occ --help       list OCC's subcommands
  ls, cat, grep …  uutils coreutils, sed and grep, as WebAssembly
  cd, pwd, clear   shell builtins

Pipes, redirection and && work: 'occ scf water.xyz hf 3-21g | grep total',
'cat urea.cif | head -20', 'occ scf water.xyz hf 3-21g > run.log'.

Files are shared with the tutorial pages and live only in this tab.
Drag a file onto the terminal to add it. Ctrl+C stops a running command.`;

export class Shell {
  cwd = '/';

  private controller: AbortController | null = null;

  constructor(private io: ShellIO) {}

  get busy(): boolean {
    return this.controller !== null;
  }

  interrupt(): void {
    this.controller?.abort();
  }

  /** Names worth completing on Tab: builtins, occ, and every WASI utility. */
  async commandNames(): Promise<string[]> {
    let utilities: string[] = [];
    try {
      utilities = await wasiCommands();
    } catch {
      // Tab completion is a convenience; a failed fetch shouldn't break it.
    }
    return [...BUILTINS, 'occ', ...utilities].sort();
  }

  async run(line: string): Promise<void> {
    let pipelines: Pipeline[];
    try {
      pipelines = tokenize(line);
    } catch (error) {
      if (error instanceof ParseError) {
        this.io.write(`\x1b[91msyntax error: ${error.message}\x1b[0m\r\n`);
        return;
      }
      throw error;
    }
    if (pipelines.length === 0) return;

    this.controller = new AbortController();
    const root = buildTree();

    try {
      let previous = 0;
      for (const [index, pipeline] of pipelines.entries()) {
        const connector = index === 0 ? null : pipelines[index - 1].next;
        if (connector === '&&' && previous !== 0) continue;
        if (connector === '||' && previous === 0) continue;

        previous = await this.runPipeline(pipeline, root);
        if (this.controller.signal.aborted) {
          this.io.write('\x1b[90m^C\x1b[0m\r\n');
          return;
        }
      }
    } finally {
      commitTree(root);
      this.controller = null;
    }
  }

  /** Runs one pipeline, returning the exit code of its last stage. */
  private async runPipeline(pipeline: Pipeline, root: Directory): Promise<number> {
    // Builtins change shell state, so they only make sense on their own.
    if (pipeline.stages.length === 1) {
      const builtin = this.runBuiltin(pipeline.stages[0], root);
      if (builtin !== null) return builtin;
    }

    const decoder = new TextDecoder();
    let stdin = new Uint8Array(0);
    let code = 0;

    for (const [index, stage] of pipeline.stages.entries()) {
      const last = index === pipeline.stages.length - 1;
      const program = this.resolve(stage.argv[0]);

      if (stage.stdin !== undefined) {
        const file = this.readFile(root, stage.stdin);
        if (file === null) {
          this.io.write(`\x1b[91m${stage.stdin}: no such file\x1b[0m\r\n`);
          return 1;
        }
        stdin = file;
      }

      // Only the last stage writes to the terminal; earlier ones feed a pipe.
      const captured: Uint8Array[] = [];
      const errors: Uint8Array[] = [];
      const toTerminal = last && stage.stdout === undefined;

      const ctx: ExecContext = {
        argv: stage.argv,
        cwd: this.cwd,
        stdin,
        root,
        signal: this.controller!.signal,
        write: (chunk) => {
          if (toTerminal) this.io.write(crlf(decoder.decode(chunk, { stream: true })));
          else captured.push(chunk);
        },
        writeErr: (chunk) => {
          if (stage.stderr) errors.push(chunk);
          else this.io.write(`\x1b[91m${crlf(decoder.decode(chunk, { stream: true }))}\x1b[0m`);
        },
      };

      code = await program.run(ctx);
      if (this.controller!.signal.aborted) return 130;

      const output = concat(captured);
      if (stage.stdout) this.writeFile(root, stage.stdout.path, output, stage.stdout.append);
      if (stage.stderr) this.writeFile(root, stage.stderr.path, concat(errors), stage.stderr.append);
      stdin = output;

      // A failing stage stops the pipeline, as `set -o pipefail` would.
      if (code !== 0 && !last) return code;
    }

    return code;
  }

  private resolve(name: string): Program {
    // Anything that isn't occ goes to the WASI side, which reports unknown
    // commands itself with a message naming the program.
    return name === 'occ' ? occ : wasiProgram;
  }

  private runBuiltin(stage: Stage, root: Directory): number | null {
    const [name, ...args] = stage.argv;

    switch (name) {
      case 'clear':
        this.io.clear();
        return 0;

      case 'pwd':
        this.io.write(`${this.cwd}\r\n`);
        return 0;

      case 'help':
        this.io.write(crlf(HELP) + '\r\n');
        return 0;

      case 'exit':
        this.io.write('\x1b[90mNothing to exit — this is a browser tab.\x1b[0m\r\n');
        return 0;

      case 'cd': {
        const target = normalize(args[0] ?? '/', this.cwd);
        if (target !== '/' && resolveDirectory(root, target) === null) {
          this.io.write(`\x1b[91mcd: ${args[0]}: no such directory\x1b[0m\r\n`);
          return 1;
        }
        this.cwd = target;
        return 0;
      }

      default:
        return null;
    }
  }

  private readFile(root: Directory, path: string): Uint8Array | null {
    const absolute = normalize(path, this.cwd);
    const dir = resolveDirectory(root, dirname(absolute));
    const entry = dir?.contents.get(absolute.slice(absolute.lastIndexOf('/') + 1));
    return entry instanceof File ? entry.data : null;
  }

  private writeFile(root: Directory, path: string, content: Uint8Array, append: boolean): void {
    const absolute = normalize(path, this.cwd);
    if (absolute === '/dev/null') return;
    const parts = absolute.split('/').filter(Boolean);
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

    const existing = dir.contents.get(name);
    const previous = append && existing instanceof File ? existing.data : new Uint8Array(0);
    dir.contents.set(name, new File(concat([previous, content])));
  }
}

/** xterm needs CRLF; every program here emits plain LF. */
function crlf(text: string): string {
  return text.replace(/\r?\n/g, '\r\n');
}

function concat(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.byteLength;
  }
  return out;
}
