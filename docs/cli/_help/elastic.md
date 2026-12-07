```text
compute elastic tensor properties or meshes
Usage: occ elastic [OPTIONS]

Options:
  -h,--help                   Print this help message and exit
  --help-all                  Show help for all sub commands
  --tensor TEXT REQUIRED      input tensor filename (txt)
  --crystal TEXT              input crystal structure (CIF) for face analysis
  --max-surfaces INT          maximum number of crystal surfaces to analyze
  --subdivisions INT          icosphere mesh subdivisions (resolution) for surfaces
  --json TEXT                 JSON filename for output
  --scale FLOAT               maximum extent for property
```

<small>From `occ 0.10.0 (fd5fdef4b)`.</small>
