// Messages between the shell and wasi.worker.ts.

export interface WasiRequest {
  moduleUrl: string;
  argv: string[];
  env: string[];
  cwd: string;
  stdin: Uint8Array;
  /** Stream stdout as a tty; otherwise capture it and return it at exit. */
  stdoutIsTerminal: boolean;
  files: Record<string, Uint8Array>;
  dirs: string[];
}

export type WasiResponse =
  | { type: 'stdout'; data: Uint8Array }
  | { type: 'stderr'; data: Uint8Array }
  | {
      type: 'exit';
      code: number;
      files: Record<string, Uint8Array>;
      dirs: string[];
      stdout: Uint8Array;
    };
