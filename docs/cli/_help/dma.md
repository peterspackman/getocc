```text
distributed multipoles (DMA), partial charges and bond orders
Usage: occ dma [OPTIONS] wavefunction

Positionals:
  wavefunction TEXT REQUIRED  wavefunction file input

Options:
  -h,--help                   Print this help message and exit
  --help-all                  Show help for all sub commands
  -p,--punch TEXT             punch file output (default: dma.punch)
  --no-punch                  disable punch file output
  --json TEXT                 JSON file with the settings, frame and effective per-site radii/limits alongside the multipoles
  --charges TEXT:{mulliken,lowdin,chelpg,hirshfeld,eeq,xtb} ...
                              partial charge schemes to report and write to --json, comma separated
  --bond-orders               report Mayer bond orders and write them to --json
  --max-rank,--limit INT:INT in [0 - 10]
                              maximum angular momenta (l_max) for multipoles (default: 4)
  --switch,--big-exponent FLOAT
                              switch parameter for DMA algorithm (default: 4.0)
  --include-nuclei,--no-nuclei{false}
                              include the nuclear contribution to the multipoles (default: on)
  --atom-radius <El>=<Angstrom> ...
                              site radius in Angstrom for an element, repeatable: --atom-radius H=0.35 --atom-radius C=0.65 (--atom-radius H 0.35 C 0.65 also accepted)
  --atom-limit <El>=<rank> ...
                              maximum rank for an element, repeatable: --atom-limit H=1 --atom-limit C=4 (--atom-limit H 1 C 4 also accepted). Clamped to --max-rank
  --wfn-rotation,--wfn_rotation FLOAT x 9
                              rotation applied to the wavefunction before analysis (row major)
  --wfn-translation,--wfn_translation FLOAT x 3
                              translation applied to the wavefunction before analysis (Angstrom, after the rotation)
  --axis-method TEXT:{none,nc,pca,moi}
                              molecular axis method: none, nc, pca, moi (default: none)
  --axis-atoms INT x 3        atom indices for nc axis method (0-based, e.g., --axis-atoms 0 1 2)
  --oriented-xyz TEXT         output filename for the analysed (oriented) geometry
  --write-oriented-xyz        write the analysed geometry to oriented.xyz
  --axis-file TEXT            output filename for neighcrys-compatible axis file
  --write-axis-file           write neighcrys-compatible molecular axis file
  --write-csp-input TEXT      write force-field JSON (molecules + multipoles + pair potentials + settings) for CSP programs
  --csp-force-field TEXT:{w99,williams,fit,williams-de,de,williams_de,none} [w99] 
                              short-range parameter set written with --write-csp-input:
                                w99          Williams-1999 exp-6, NEIGHCRYS-typed (H_W1, C_W3, ...)
                                fit          FIT (Williams/Cox) exp-6, typed with the H_F1/H_F2 polar-hydrogen split
                                williams-de  Williams DE exp-6, element-based (no atom typing)
                                none         no short-range parameters
```

<small>From `occ 0.10.0 (fd5fdef4b)`.</small>
