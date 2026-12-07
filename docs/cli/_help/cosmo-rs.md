```text
compute an openCOSMO-RS solvation free energy
Usage: occ cosmo-rs [OPTIONS] [geometry]

Positionals:
  geometry TEXT               input geometry file (xyz)

Options:
  -h,--help                   Print this help message and exit
  --help-all                  Show help for all sub commands
  --method TEXT               DFT functional
  --basis TEXT                basis set
  --solvent TEXT              solvent name, resolved against the shipped segment ensembles
  --solvent-geometry TEXT     solvent geometry file, as an alternative to --solvent: its conductor cavity is computed rather than loaded
  --write-segments TEXT       write this molecule's segment ensemble (.rsseg) so it can be reused as a cached solvent
  --liquid-volume FLOAT       liquid-phase volume per solute molecule (Angstrom^3) for the reference-state term; omitted when unset
  --rings INT                 rings in the solute for the ring correction (default: counted from the bond graph)
  --probe FLOAT               solvent probe radius used to build the cavity (Angstrom)
  --temperature FLOAT         temperature (K)
  --angular-points INT        Lebedev order per atom for the cavity
  --unconstrained-charge      do not constrain the surface charge to -q
  --cartesian                 use cartesian (6d) basis functions
  --list-available-solvents   list solvents with a cached segment ensemble and exit
```

<small>From `occ 0.10.0 (fd5fdef4b)`.</small>
