// The shell: expands words, resolves commands to programs, wires pipes and
// redirection between them, and keeps the working directory, variables and
// last exit status.
//
// Pipes are buffered rather than streamed: each stage runs to completion and
// its output becomes the next stage's stdin. That's fine for everything occ
// and coreutils do here; the exception is something like `yes | head`, which
// never finishes (Ctrl-C stops it).

import { builtins, BUILTIN_NAMES } from './builtins';
import { expandWord, expandWords, type ExpandContext } from './expand';
import { isDirectory, listDirectory, normalize, readFile, writeFile } from './filesystem';
import { occProgram, wasiCommands, wasiProgram, type ExecContext, type Program } from './programs';
import { ParseError, tokenize, wordText, type Pipeline, type Stage, type Word } from './tokenize';

export interface ShellIO {
  write(text: string): void;
  clear(): void;
  columns(): number;
  history(): string[];
  download(name: string, content: Uint8Array): void;
  /** Opens the browser's file picker; resolves with what was chosen. */
  pickFiles(): Promise<File[]>;
}

const ASSIGNMENT = /^([A-Za-z_][A-Za-z0-9_]*)=/;

export class Shell {
  cwd = '/';
  status = 0;
  env: Record<string, string> = {
    HOME: '/',
    USER: 'occ',
    SHELL: '/bin/sh',
    TERM: 'xterm-256color',
    LANG: 'C.UTF-8',
    OLDPWD: '/',
  };

  private controller: AbortController | null = null;

  constructor(readonly io: ShellIO) {}

  get busy(): boolean {
    return this.controller !== null;
  }

  interrupt(): void {
    this.controller?.abort();
  }

  /** Names worth completing on Tab: builtins, occ, and every WASI utility. */
  async commandNames(): Promise<string[]> {
    const utilities = await wasiCommands().catch(() => [] as string[]);
    return [...new Set([...BUILTIN_NAMES, 'occ', 'time', ...utilities])].sort();
  }

  async isCommand(name: string): Promise<boolean> {
    return name in builtins || name === 'occ' || (await wasiCommands()).includes(name);
  }

  async run(line: string): Promise<void> {
    let pipelines: Pipeline[];
    try {
      pipelines = tokenize(line);
    } catch (error) {
      if (!(error instanceof ParseError)) throw error;
      this.io.write(`\x1b[91msh: ${error.message}\x1b[0m\r\n`);
      this.status = 2;
      return;
    }

    this.controller = new AbortController();
    const signal = this.controller.signal;
    try {
      for (const [index, pipeline] of pipelines.entries()) {
        const connector = index === 0 ? null : pipelines[index - 1].next;
        if (connector === '&&' && this.status !== 0) continue;
        if (connector === '||' && this.status === 0) continue;

        this.status = await this.runPipeline(pipeline, signal);
        if (signal.aborted) {
          this.status = 130;
          return;
        }
      }
    } finally {
      this.controller = null;
    }
  }

  private expandContext(): ExpandContext {
    return {
      env: { ...this.env, PWD: this.cwd },
      status: this.status,
      cwd: this.cwd,
      list: listDirectory,
    };
  }

  /** Runs one pipeline, returning the exit code of its last stage. */
  private async runPipeline(pipeline: Pipeline, signal: AbortSignal): Promise<number> {
    const stages = [...pipeline.stages];

    // `time` prefixes a whole pipeline.
    const timed = stages[0].argv.length > 0 && isPlainWord(stages[0].argv[0], 'time');
    if (timed) {
      stages[0] = { ...stages[0], argv: stages[0].argv.slice(1) };
      if (stages[0].argv.length === 0) return 0;
    }
    const started = performance.now();

    let stdin: Uint8Array = new Uint8Array(0);
    let code = 0;

    for (const [index, stage] of stages.entries()) {
      const last = index === stages.length - 1;
      const result = await this.runStage(stage, stdin, last, signal);
      if (signal.aborted) return 130;
      code = result.code;
      stdin = result.output;
    }

    if (timed) {
      const seconds = (performance.now() - started) / 1000;
      const minutes = Math.floor(seconds / 60);
      this.io.write(`\r\nreal\t${minutes}m${(seconds - minutes * 60).toFixed(3)}s\r\n`);
    }
    return code;
  }

  private async runStage(
    stage: Stage,
    pipedIn: Uint8Array,
    last: boolean,
    signal: AbortSignal,
  ): Promise<{ code: number; output: Uint8Array }> {
    const empty = { output: new Uint8Array(0) };
    const ctx = this.expandContext();

    // Leading NAME=value words: on their own they set shell variables;
    // before a command they set its environment only.
    const assignments: Record<string, string> = {};
    let words = stage.argv;
    while (words.length > 0) {
      const match = words[0][0]?.quote === 'none' ? ASSIGNMENT.exec(words[0][0].text) : null;
      if (!match) break;
      const value = expandWord(words[0], ctx)[0].slice(match[0].length);
      assignments[match[1]] = value;
      words = words.slice(1);
    }
    if (words.length === 0) {
      Object.assign(this.env, assignments);
      return { code: 0, ...empty };
    }

    const argv = expandWords(words, ctx);
    const name = argv[0];

    let stdin = pipedIn;
    if (stage.stdin) {
      const path = this.redirectPath(stage.stdin, ctx);
      const content = path === '/dev/null' ? new Uint8Array(0) : readFile(path);
      if (content === undefined) {
        this.error(`sh: ${wordText(stage.stdin)}: No such file or directory`);
        return { code: 1, ...empty };
      }
      stdin = content;
    }

    const program = await this.resolve(name);
    if (!program) {
      this.error(`${name}: command not found`);
      return { code: 127, ...empty };
    }

    // Only the last stage, unredirected, talks to the terminal.
    const stdoutIsTerminal = last && !stage.stdout;
    const stderrToStdout = stage.stderr === 'stdout';
    const stderrFile = typeof stage.stderr === 'object' ? stage.stderr : undefined;

    const captured: Uint8Array[] = [];
    const errors: Uint8Array[] = [];
    const encoder = new TextEncoder();
    const outDecoder = new TextDecoder();
    const errDecoder = new TextDecoder();
    const bytes = (chunk: Uint8Array | string) =>
      typeof chunk === 'string' ? encoder.encode(chunk) : chunk;

    const write = (chunk: Uint8Array | string) => {
      if (stdoutIsTerminal) this.io.write(crlf(outDecoder.decode(bytes(chunk), { stream: true })));
      else captured.push(bytes(chunk));
    };

    const exec: ExecContext = {
      argv,
      cwd: this.cwd,
      env: { ...this.env, ...assignments, PWD: this.cwd, COLUMNS: String(this.io.columns()) },
      stdin,
      stdoutIsTerminal,
      signal,
      write,
      writeErr: (chunk) => {
        if (stderrToStdout) write(chunk);
        else if (stderrFile) errors.push(bytes(chunk));
        else this.io.write(`\x1b[91m${crlf(errDecoder.decode(bytes(chunk), { stream: true }))}\x1b[0m`);
      },
    };

    let code: number;
    try {
      code = await program.run(exec);
    } catch (error) {
      this.error(`${name}: ${(error as Error).message}`);
      code = 1;
    }
    if (signal.aborted) return { code: 130, ...empty };

    if (stderrFile && !this.redirect(stderrFile.path, concat(errors), stderrFile.append, ctx)) {
      return { code: 1, ...empty };
    }
    const output = concat(captured);
    if (stage.stdout) {
      if (!this.redirect(stage.stdout.path, output, stage.stdout.append, ctx)) return { code: 1, ...empty };
      return { code, ...empty };
    }
    return { code, output };
  }

  private async resolve(name: string): Promise<Program | null> {
    if (name in builtins) return builtins[name](this);
    if (name === 'occ') return occProgram;
    if ((await wasiCommands()).includes(name)) return wasiProgram;
    return null;
  }

  private redirectPath(word: Word, ctx: ExpandContext): string {
    const expanded = expandWord(word, ctx);
    return normalize(expanded[0], this.cwd);
  }

  /** Writes a redirect target; false (with a message) if it can't. */
  private redirect(word: Word, content: Uint8Array, append: boolean, ctx: ExpandContext): boolean {
    const path = this.redirectPath(word, ctx);
    if (path === '/dev/null') return true;
    if (isDirectory(path)) {
      this.error(`sh: ${wordText(word)}: Is a directory`);
      return false;
    }
    const parent = path.slice(0, path.lastIndexOf('/')) || '/';
    if (!isDirectory(parent)) {
      this.error(`sh: ${wordText(word)}: No such file or directory`);
      return false;
    }
    const previous = append ? readFile(path) ?? new Uint8Array(0) : new Uint8Array(0);
    writeFile(path, concat([previous, content]));
    return true;
  }

  private error(message: string): void {
    this.io.write(`\x1b[91m${message}\x1b[0m\r\n`);
  }
}

function isPlainWord(word: Word, text: string): boolean {
  return word.length === 1 && word[0].quote === 'none' && word[0].text === text;
}

/** xterm needs CRLF; every program here emits plain LF. */
export function crlf(text: string): string {
  return text.replace(/\r?\n/g, '\r\n');
}

export function concat(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.byteLength;
  }
  return out;
}
