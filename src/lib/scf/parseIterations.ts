// Reads the SCF iteration table out of occ's output.
//
//    #         E (Hartrees)       |dE|/E max|FDS-SDF|     T (s)
//    1     -76.340135661885  4.40382e-01  6.83615e-02  4.14e-02
//
// occ prints other numeric tables (energy components, timings), so the columns
// are matched exactly rather than loosely, and the header is used to confirm we
// are inside the right table.

export interface ScfIteration {
  iteration: number;
  /** Total energy in Hartree. */
  energy: number;
  /** Relative energy change, |dE|/E. */
  energyError: number;
  /** DIIS error, max|FDS-SDF|. */
  diisError: number;
  seconds: number;
}

const HEADER = /^\s*#\s+E \(Hartrees\)/;
const ROW =
  /^\s*(\d+)\s+(-?\d+\.\d+)\s+([\d.]+e[+-]\d+)\s+([\d.]+e[+-]\d+)\s+([\d.]+e[+-]\d+)\s*$/i;

export function parseScfIterations(output: string): ScfIteration[] {
  const rows: ScfIteration[] = [];
  let seenHeader = false;

  for (const line of output.split('\n')) {
    if (HEADER.test(line)) {
      // A second SCF in the same output starts a fresh table.
      seenHeader = true;
      rows.length = 0;
      continue;
    }
    if (!seenHeader) continue;

    const match = ROW.exec(line);
    if (!match) continue;

    rows.push({
      iteration: Number(match[1]),
      energy: Number(match[2]),
      energyError: Number(match[3]),
      diisError: Number(match[4]),
      seconds: Number(match[5]),
    });
  }

  return rows;
}
