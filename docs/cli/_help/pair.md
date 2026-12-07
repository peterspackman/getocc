```text
compute pair energy
Usage: occ pair [OPTIONS]

Options:
  -h,--help                   Print this help message and exit
  --help-all                  Show help for all sub commands
  -m,--model TEXT             Energy model
  -a,--monomer_a,--monomer-a TEXT REQUIRED
                              Monomer wavefunction source A
  -b,--monomer_b,--monomer-b TEXT REQUIRED
                              Monomer wavefunction source B
  --rotation-a,--rotation_a FLOAT x 9
                              Rotation for monomer A (row major order)
  --rotation-b,--rotation_b FLOAT x 9
                              Rotation for monomer B (row major order)
  --translation-a,--translation_a FLOAT x 3
                              Translation for monomer A
  --translation-b,--translation_b FLOAT x 3
                              Translation for monomer B
  --json TEXT                 JSON filename for output
```

<small>From `occ 0.10.0 (fd5fdef4b)`.</small>
