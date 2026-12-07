```text
compute crystal lattice energy
Usage: occ elat [OPTIONS] crystal

Positionals:
  crystal TEXT REQUIRED       input crystal structure (CIF)

Options:
  -h,--help                   Print this help message and exit
  --help-all                  Show help for all sub commands
  -m,--model TEXT             energy model: ce-b3lyp (default), ce-hf, ce-1p, ce-2p, ce-5p, or gfn2 (also gfn2-xtb, xtb) for tight binding
  --json TEXT                 JSON filename for output (default: {basename}_elat_results.json)
  -r,--radius FLOAT           maximum radius (Angstroms) for neighbours
  --charges TEXT              system net charge
  --multiplicities TEXT       spin multiplicities (comma-separated for each unique molecule)
  --radius-increment FLOAT    step size (Angstroms) direct space summation
  --convergence-threshold,--convergence_threshold FLOAT
                              energy convergence threshold (kJ/mol) for direct space summation
  -w,--wolf                   accelerate convergence using Wolf sum
  --spherical                 use pure spherical basis sets
  --crystal-polarization,--crystal_polarization
                              calculate polarization term using full crystal electric field
  --all-pairs                 write all pairs of interactions
  --xtb                       use xtb for interaction energies
  --external-command TEXT     external command for energy calculations (for model=external)
  --normalize-hbonds          normalize hydrogen bond lengths
  --elastic-fit               run elastic tensor fitting after lattice energy calculation
```

<small>From `occ 0.10.0 (fd5fdef4b)`.</small>
