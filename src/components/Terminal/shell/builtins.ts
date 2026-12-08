// Commands the shell runs itself, because they change its state (cd, export)
// or reach outside the terminal (upload, download). They take the same
// ExecContext as any program, so `history | grep scf` works.

import { basename, isDirectory, normalize, readFile, writeFile } from './filesystem';
import type { ExecContext, Program } from './programs';
import { SAMPLE_FILES } from './samples';
import type { Shell } from './shell';

type Builtin = (shell: Shell, ctx: ExecContext) => number | Promise<number>;

const HELP = `This is a small shell running in your browser, with occ 0.10.0 and
uutils coreutils compiled to WebAssembly. Nothing leaves your machine.

  occ --help              occ's subcommands; try: occ scf water.xyz hf 3-21g
  ls cat head grep sed …  coreutils (type 'coreutils --list' for all of them)
  upload, download FILE   move files between this tab and your computer
  examples                put the sample inputs back
  cd pwd export history time which clear

Pipes, redirection, globs and variables work: 'occ scf water.xyz hf 3-21g
| grep -i energy', 'ls *.xyz', 'time occ tb urea.cif > tb.log 2>&1'. There
are no loops, functions or command substitution.

Ctrl-C stops a running command; its changes to files are thrown away.
Ctrl-R searches history. Files live in this browser until you remove them.
`;

function out(ctx: ExecContext, text: string): void {
  ctx.write(text);
}

function err(ctx: ExecContext, text: string): void {
  ctx.writeErr(text);
}

const table: Record<string, Builtin> = {
  cd(shell, ctx) {
    const arg = ctx.argv[1];
    const target = arg === '-' ? shell.env.OLDPWD : normalize(arg ?? shell.env.HOME, shell.cwd);
    if (!isDirectory(target)) {
      err(ctx, `cd: ${arg}: No such directory\n`);
      return 1;
    }
    shell.env.OLDPWD = shell.cwd;
    shell.cwd = target;
    if (arg === '-') out(ctx, target + '\n');
    return 0;
  },

  pwd(shell, ctx) {
    out(ctx, shell.cwd + '\n');
    return 0;
  },

  export(shell, ctx) {
    const args = ctx.argv.slice(1);
    if (args.length === 0) {
      for (const [key, value] of Object.entries(shell.env).sort()) {
        out(ctx, `export ${key}=${JSON.stringify(value)}\n`);
      }
      return 0;
    }
    for (const arg of args) {
      const at = arg.indexOf('=');
      if (at > 0) shell.env[arg.slice(0, at)] = arg.slice(at + 1);
      else shell.env[arg] ??= '';
    }
    return 0;
  },

  unset(shell, ctx) {
    for (const name of ctx.argv.slice(1)) delete shell.env[name];
    return 0;
  },

  history(shell, ctx) {
    const entries = shell.io.history();
    const width = String(entries.length).length;
    entries.forEach((line, i) => out(ctx, `${String(i + 1).padStart(width + 2)}  ${line}\n`));
    return 0;
  },

  help(_shell, ctx) {
    out(ctx, HELP);
    return 0;
  },

  clear(shell) {
    shell.io.clear();
    return 0;
  },

  exit(_shell, ctx) {
    err(ctx, 'exit: this shell lives in a browser tab; close the tab to leave\n');
    return 0;
  },

  async which(shell, ctx) {
    let code = 0;
    for (const name of ctx.argv.slice(1)) {
      if (name in table) out(ctx, `${name}: shell builtin\n`);
      else if (name === 'occ') out(ctx, 'occ: occ 0.10.0, WebAssembly\n');
      else if (await shell.isCommand(name)) out(ctx, `${name}: uutils, WebAssembly\n`);
      else {
        err(ctx, `${name} not found\n`);
        code = 1;
      }
    }
    return code;
  },

  download(shell, ctx) {
    const names = ctx.argv.slice(1);
    if (names.length === 0) {
      err(ctx, 'usage: download FILE...\n');
      return 2;
    }
    let code = 0;
    for (const name of names) {
      const content = readFile(normalize(name, shell.cwd));
      if (!content) {
        err(ctx, `download: ${name}: No such file\n`);
        code = 1;
        continue;
      }
      shell.io.download(basename(name), content);
    }
    return code;
  },

  async upload(shell, ctx) {
    // Ctrl-C gives up waiting, in case the picker never reports back.
    const aborted = new Promise<File[]>((resolve) =>
      ctx.signal.addEventListener('abort', () => resolve([]), { once: true }),
    );
    const files = await Promise.race([shell.io.pickFiles(), aborted]);
    if (ctx.signal.aborted) return 130;
    if (files.length === 0) {
      err(ctx, 'upload: nothing chosen\n');
      return 1;
    }
    for (const file of files) {
      const content = new Uint8Array(await file.arrayBuffer());
      writeFile(normalize(file.name, shell.cwd), content);
      out(ctx, `${file.name} (${content.byteLength} bytes)\n`);
    }
    return 0;
  },

  examples(_shell, ctx) {
    const encoder = new TextEncoder();
    for (const [name, content] of Object.entries(SAMPLE_FILES)) {
      writeFile('/' + name, encoder.encode(content));
      out(ctx, `/${name}\n`);
    }
    return 0;
  },
};
table.type = table.which;

export const BUILTIN_NAMES = Object.keys(table);

/** Builtins as Programs, bound to a shell. */
export const builtins: Record<string, (shell: Shell) => Program> = Object.fromEntries(
  Object.entries(table).map(([name, fn]) => [
    name,
    (shell: Shell): Program => ({ run: async (ctx) => fn(shell, ctx) }),
  ]),
);
