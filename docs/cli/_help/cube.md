```text
compute molecule/qm properties on points
Usage: occ cube [OPTIONS] input [property] [spin]

Positionals:
  input TEXT REQUIRED         input geometry file (xyz, wavefunction ...)
  property TEXT               property to evaluate (default=density)
  spin TEXT                   spin (for e.g. electron density) [alpha,beta,default=both]

Options:
  -h,--help                   Print this help message and exit
  --help-all                  Show help for all sub commands
  --orbital TEXT              orbital specification (e.g., 'homo', 'lumo', 'homo-1', 'lumo+2', '5', 'all') [default=all]
  --functional TEXT           DFT functional for XC density [default=blyp]
  -n,--steps INT [{}]         Number of steps in each direction
  --points TEXT               list of points/mesh file requesting points to evaluate the property
  -o,--output TEXT            destination to write file
  --origin FLOAT [{}]         origin/starting point for grid
  -a,--direction-a,--direction_a,--da FLOAT [{}] 
                              Translation in direction A
  -b,--direction-b,--direction_b,--db FLOAT [{}] 
                              Translation in direction B
  -c,--direction-c,--direction_c,--dc FLOAT [{}] 
                              Translation in direction C
  --adaptive                  Use adaptive bounds calculation
  --threshold FLOAT           Value threshold for adaptive bounds (default=1e-8)
  --buffer FLOAT              Buffer distance for adaptive bounds in Angstrom (default=2.0)
  --format TEXT               Output format: cube, ggrid, pgrid (default=cube)
  --crystal TEXT              CIF file for crystal structure (enables symmetry-aware pgrid generation)
  --unit-cell                 Generate grid for unit cell only (requires --crystal)
  --list-properties           List all supported properties and exit
```

<small>From `occ 0.10.0 (fd5fdef4b)`.</small>
