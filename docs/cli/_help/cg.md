```text
compute crystal growth free energies
Usage: occ cg [OPTIONS] input

Positionals:
  input TEXT REQUIRED         input CIF

Options:
  -h,--help                   Print this help message and exit
  --help-all                  Show help for all sub commands
  -r,--radius FLOAT           maximum radius (Angstroms) for neighbours
  -m,--model TEXT             energy model for pair interactions:
                                ce-b3lyp (default), ce-hf, ce-1p, ce-2p, ce-5p  CrystalExplorer DFT models
                                gfn2 (also gfn2-xtb, xtb)                       tight-binding via the in-tree xtb backend
                                williams, dma                                   DMA multipoles + element-based exp-6 (Williams-DE)
                                fit, w99                                        DMA multipoles + typed exp-6 (FIT / Williams-99)
  --dma-model TEXT            DMA reference model implying method+basis (default ce-b3lyp); only used by the dma/williams models
  --dma-method TEXT           override the DMA reference QM method (default: from --dma-model)
  --dma-basis TEXT            override the DMA reference basis set (default: from --dma-model)
  --convergence-threshold,--convergence_threshold FLOAT
                              energy convergence threshold (kJ/mol) for direct space summation
  -c,--cg-radius FLOAT        maximum radius (Angstroms) for nearest neighbours in CG file (must be <= radius)
  -s,--solvent TEXT           solvent name, or a mixture as name:fraction,name:fraction (mixtures require --solvation-model cosmo-rs)
  --solvation-model TEXT      solvation model: smd (default), cosmo-rs, none
  --temperature FLOAT         temperature in K for the solvation model
  --solvent-probe FLOAT       solvent probe radius (Angstrom) for the conductor cavity (cosmo-rs only; SMD builds its own cavity)
  --solvation-descriptors     print a per-contact table of solvation descriptors; which ones are available depends on the solvation model
  --charges TEXT              system net charge
  -w,--wavefunction-choice TEXT
                              wavefunctions used for pair interactions: gas or solvated (cosmo-rs supports gas only)
  --write-kmcpp               write out an input file for kmcpp program
  --xtb                       use xtb for interaction energies
  --dry-run                   don't calculate any interaction energies, but calculate a net and structure file
  -d,--dump                   Write dump files
  --no-cache                  don't write or reuse cached wavefunctions, monomer energies, solvation surfaces or pair energies; results files are still written
  --atomic                    Crystal is atomic (i.e. no bonds)
  --asymmetric-solvent-contribution,--asymmetric_solvent_contribution
                              Crystal growth interactions will not have permutational symmetry (i.e. A->B != B->A) (default: false)
  --gamma-point-molecules,--gamma_point_molecules
                              Enforce that the resulting unit cell molecules (e.g. in the net file) must have geometric centroids in the range [0,1) (default: true)
  --surface-energies INT      Number of surfaces to compute energies for, writing .gmf morphology files. Deprecated: a count can split a Friedel pair and skew the Wulff construction; use --surface-d-min
  --surface-d-min FLOAT       Calculate surface energies for every face with interplanar spacing >= this (Angstrom), and write .gmf morphology files. Preferred over --surface-energies
  --morphology                Compute particle size/shape-dependent (surface/edge/corner) energies; implies --surface-energies
  --morphology-sizes INT ...  particle sizes in molecules for --morphology, comma separated (default 1000,2000,4000,8000,16000,32000)
  --morphology-bonds          write the stamped neighbour bonds the particle decomposition uses into the results file
  --morphology-shape TEXT     file of 'h k l distance' lines, one face per form, giving a particle shape to use instead of the Wulff shape for --morphology. A line 'shape <name>' starts another habit, so one file can hold a whole scan: the pair energies and surface enumeration are then done once and each extra habit costs only its own shape. Results go to 'morphologies' in the JSON when there is more than one
  --list-available-solvents   List available solvents and exit
```

<small>From `occ 0.10.0 (fd5fdef4b)`.</small>
