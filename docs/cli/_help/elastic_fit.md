```text
fit elastic tensor from pairwise interaction energies
Usage: occ elastic_fit [OPTIONS] json_file

Positionals:
  json_file TEXT:FILE REQUIRED
                              Input JSON file (elat results or elastic_fit_pairs format)

Options:
  -h,--help                   Print this help message and exit
  --help-all                  Show help for all sub commands
  -o,--out TEXT               Output filename for elastic tensor
  -s,--scale FLOAT            Factor to scale alpha by.
  -p,--potential TEXT         Potential type to fit to. Either 'morse' or 'lj'.
  -g,--gulp-file TEXT         Write coarse grained crystal as a GULP input file.
  --gulp-scale FLOAT          Fraction of pair distance to set min and max cutoff for GULP.
  --include-positive          Whether or not to include positive dimer energies when fitting the elastic tensor.
  --max-to-zero               Whether or not to shift all pair energies such that the maximum is zero.
  --solver TEXT               Linear solver type for elastic tensor calculation. Options: 'lu', 'svd' (default), 'qr', 'ldlt'.
  -t,--temperature FLOAT      Temperature in Kelvin for Uvib calculation.
  --svd-threshold FLOAT       SVD threshold for pseudoinverse (when using SVD solver).
  --animate-phonons           Animate the phonons and write them to XYZ files.
  --save-debug-matrices       Save debug matrices (D_ij, D_ei, D_ee, etc.) to files.
  --mp-shrinking-factors UINT Shrinking factors for Monkhorst-Pack for phonons (either 1 or 3 numbers).
  --mp-shift FLOAT            Origin shift for Monkhorst-Pack for phonons (either 1 or 3 numbers)
  --export-pairs TEXT         Export minimal pairs JSON (for testing/external use)
```

<small>From `occ 0.10.0 (fd5fdef4b)`.</small>
