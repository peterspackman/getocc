// Tab completion: command names in command position, occ's subcommands after
// `occ`, $VARIABLES, and otherwise files and directories (only directories
// after `cd`).

import { listDirectory, normalize } from './filesystem';
import type { Completion } from './lineEditor';
import type { Shell } from './shell';

// occ 0.10.0's WebAssembly build, checked with `occ <name> --help` (it has no
// `lua`). Static, because asking occ means starting its whole runtime just to
// complete a word.
export const OCC_SUBCOMMANDS: [string, string][] = [
  ['cg', 'crystal growth free energies'],
  ['compack', 'compare crystal packings (COMPACK-style)'],
  ['cosmo-rs', 'openCOSMO-RS solvation free energy'],
  ['cube', 'molecule/QM properties on points'],
  ['describe', 'atomic and molecular descriptors'],
  ['dimers', 'dimers in a crystal'],
  ['dma', 'distributed multipoles, charges and bond orders'],
  ['elastic', 'elastic tensor properties or meshes'],
  ['elastic_fit', 'fit an elastic tensor from pair energies'],
  ['elat', 'crystal lattice energy'],
  ['embed', 'embedded SCF on the unique molecules of a crystal'],
  ['isosurface', 'molecular isosurfaces'],
  ['pair', 'pair energy'],
  ['population', 'alias for dma'],
  ['ropt', 'rigid-molecule crystal structure optimisation'],
  ['scf', 'SCF on a molecular geometry'],
  ['surface_cuts', 'surface cuts for a crystal'],
  ['tb', 'GFN2-xTB single point'],
  ['view', 'view molecules and crystals in the terminal'],
];

export async function complete(shell: Shell, before: string, word: string): Promise<Completion> {
  // The words of the current command, i.e. after the last | ; && or ||.
  const current = before.split(/\|\|?|&&|;/).pop() ?? '';
  const previous = current.trim().split(/\s+/).filter(Boolean);
  const match = (names: string[]) => names.filter((name) => name.startsWith(word));

  if (word.startsWith('$')) {
    return { candidates: Object.keys(shell.env).map((key) => '$' + key).filter((v) => v.startsWith(word)) };
  }

  if (previous.length === 0 && !word.includes('/')) {
    return { candidates: match(await shell.commandNames()) };
  }

  if (previous.length === 1 && previous[0] === 'occ' && !word.startsWith('-')) {
    return { candidates: match(OCC_SUBCOMMANDS.map(([name]) => name)) };
  }

  const onlyDirectories = previous[0] === 'cd';
  const home = shell.env.HOME || '/';
  const typed = word.startsWith('~/') ? home.replace(/\/$/, '') + word.slice(1) : word;
  const slash = typed.lastIndexOf('/');
  const shownPrefix = slash === -1 ? '' : word.slice(0, word.length - (typed.length - slash - 1));
  const dir = slash === -1 ? shell.cwd : normalize(typed.slice(0, slash + 1) || '/', shell.cwd);
  const stem = typed.slice(slash + 1);

  const candidates = listDirectory(dir)
    .filter((entry) => entry.startsWith(stem))
    .filter((entry) => !onlyDirectories || entry.endsWith('/'))
    .filter((entry) => stem.startsWith('.') || !entry.startsWith('.'))
    .map((entry) => shownPrefix + entry);
  return { candidates };
}
