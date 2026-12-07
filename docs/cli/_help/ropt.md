```text
optimize rigid molecule crystal structure
Usage: occ ropt [OPTIONS] crystal

Positionals:
  crystal TEXT REQUIRED       input crystal structure (CIF or structure JSON)

Options:
  -h,--help                   Print this help message and exit
  --help-all                  Show help for all sub commands
  -o,--output TEXT            output CIF filename (default: <input>_opt.cif)
  --write-structure TEXT      write structure JSON after optimization
  --write-elastic TEXT        write elastic tensor to file (.json or .txt)
  --trajectory                write trajectory to XYZ file
  -m,--model TEXT             energy model for DMA calculation (default: ce-b3lyp)
  --charges TEXT              molecular charges (comma-separated)
  --multiplicities TEXT       spin multiplicities (comma-separated)
  --optimizer TEXT            optimization method: mstmin (default), lbfgs, trust-region
  -r,--radius FLOAT           neighbor cutoff in Angstrom (default: 20.0)
  --gtol FLOAT                gradient convergence tolerance (default: 1e-3)
  --etol FLOAT                energy convergence tolerance (default: 1e-5)
  --max-iter INT              maximum iterations (default: 200)
  --max-order INT             max multipole interaction order lA+lB (default: 4)
  --optimize-cell             optimize unit cell (constrained by lattice symmetry)
  --pressure FLOAT            external pressure in GPa (enthalpy objective)
  --no-elastic                skip elastic tensor after cell optimization
  --no-ewald                  disable Ewald electrostatics
```

<small>From `occ 0.10.0 (fd5fdef4b)`.</small>
