// Everything the OCC WASM image ships with (basis sets, method/solvent/xTB and
// DFT-D parameter files, Emscripten's own directories). These belong to occ,
// not the user, so they never enter the shared filesystem or the file lists.
//
// Dependency-free on purpose: the tutorial pages import this without pulling in
// the WASI shim the terminal needs.

const SYSTEM_PREFIXES = [
  '/basis/',
  '/dftd3/',
  '/dftd4/',
  '/methods/',
  '/solvent/',
  '/xtb/',
  '/dev/',
  '/proc/',
  '/tmp/',
  '/home/',
];

const SYSTEM_FILES = new Set(['/sgdata.json']);

export function isSystemPath(path: string): boolean {
  return SYSTEM_FILES.has(path) || SYSTEM_PREFIXES.some((prefix) => path.startsWith(prefix));
}
