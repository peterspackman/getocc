```text
Perform embedded SCF calculations on symmetry unique molecules in a crystal
Usage: occ embed [OPTIONS] cif

Positionals:
  cif TEXT:FILE REQUIRED      CIF crystal structure file

Options:
  -h,--help                   Print this help message and exit
  --help-all                  Show help for all sub commands
  --method TEXT               quantum mechanical method
  --basis TEXT                basis set name
  --charge-scheme TEXT        charge analysis scheme (mulliken, hirshfeld, chelpg)
  --wolf,--no-wolf{false}     use Wolf sum instead of regular point charges
  --atomic                    treat each atom as separate molecule (for ionic crystals)
  --charges,--net-charges INT ...
                              net charges for each molecule/atom (comma-separated)
  --multiplicities INT ...    multiplicities for each molecule/atom (comma-separated)
  --wolf-alpha FLOAT          Wolf sum damping parameter
  --wolf-cutoff FLOAT         Wolf sum cutoff radius (Angstroms)
  --pair-radius FLOAT         Radius for computing CE pair energies (Angstroms)
  --max-cycles INT            maximum embedding cycles
  --write-kmcpp               write <prefix>_kmcpp.json: embedded pair energies on every unit cell molecule's neighbours
  --output-prefix TEXT        output file prefix
```

<small>From `occ 0.10.0 (fd5fdef4b)`.</small>
