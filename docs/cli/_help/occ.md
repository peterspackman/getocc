```text
occ - A program for quantum chemistry
Usage: occ [OPTIONS] SUBCOMMAND

Options:
  -h,--help                   Print this help message and exit
  --config [occ_input.toml]   Read configuration from an ini or TOML file
  --help-all                  Show help for all sub commands
  --version                   Display program version information and exit
  --threads{1} [1]            number of threads
  --verbosity{2} [2]          logging verbosity {0=silent,1=minimal,2=normal,3=verbose,4=debug}
  --no-banner{false},--banner{true}
                              print the version header and the timings at exit
  --bond-tolerance,--bond_tolerance FLOAT [0.4] 
                              covalent bond tolerance in Angstrom, added to the sum of covalent radii when assigning bonds
  --no-bonds,--no_bonds TEXT ...
                              elements excluded from automatic bond detection, e.g. Ca for calcite (Ca2+ and CO3^2- units)

Subcommands:
  cg                          compute crystal growth free energies
  compack                     compare crystal packings by overlaying coordination clusters (COMPACK-style packing similarity)
  cube                        compute molecule/qm properties on points
  describe                    compute atomic/molecular descriptors
  cosmo-rs                    compute an openCOSMO-RS solvation free energy
  dimers                      compute dimers in crystal
  dma, population             distributed multipoles (DMA), partial charges and bond orders
  elastic                     compute elastic tensor properties or meshes
  elat                        compute crystal lattice energy
  elastic_fit                 fit elastic tensor from pairwise interaction energies
  embed                       Perform embedded SCF calculations on symmetry unique molecules in a crystal
  isosurface                  compute molecular isosurfaces
  lua                         Run a Lua script with the `occ` module preloaded. Mirrors the API exposed by the Python (`occpy`) and JS (`occjs`) bindings. If no script path is given, reads the script body from stdin.
  pair                        compute pair energy
  ropt                        optimize rigid molecule crystal structure
  scf                         Perform an SCF on a molecular geometry
  surface_cuts                compute surface cuts for a crystal
  tb                          Run a tight-binding (GFN2-xTB) single point on .xyz / .cif / .gen
  view                        view molecules and crystals in the terminal
```

<small>From `occ 0.10.0 (fd5fdef4b)`.</small>
