```text
Run a tight-binding (GFN2-xTB) single point on .xyz / .cif / .gen
Usage: occ tb [OPTIONS] input

Positionals:
  input TEXT:FILE REQUIRED    Geometry file (.xyz / .cif / .gen)

Options:
  -h,--help                   Print this help message and exit
  --help-all                  Show help for all sub commands
  -c,--charge FLOAT           Net charge (e)
  --multiplicity INT:POSITIVE Spin multiplicity 2S+1 (default 1). Values above 1 run the spin-unrestricted SCC. Molecular inputs only.
  --spin-polarization FLOAT   Scale on the on-site spin-polarization constants (default 1). Pass 0 to reproduce plain `xtb --uhf`, where α and β share one Hamiltonian and differ only in occupation.
  --etemp FLOAT               Electronic temperature in K for Fermi smearing of the orbital occupations (default 300). Raise it if the SCC oscillates on near-degenerate frontier orbitals. Molecular inputs only.
  -s,--solvent TEXT           SMD solvent name; also reports the solvation free energy (molecular inputs only)
  --no-multipoles{false}      Disable CAMM multipoles + anisotropic ES (charge-only SCC)
  --no-dispersion{false}      Disable D4 dispersion
  -k,--kpoints INT x 3        k-mesh (n1 n2 n3, default Γ-only)
  -L,--lattice-energy         After periodic SCC, compute molecular SCC for each symmetry-unique molecule and report lattice energy per molecule (kJ/mol). Crystal input only.
  --opt                       Geometry optimization (TRIC coordinates). Molecular only. Writes <input>_opt.xyz on convergence and <input>_trj.xyz with the trajectory.
  --opt-max-iterations,--opt_max_iterations INT:POSITIVE
                              Maximum number of optimization steps (default 100)
  --freq,--frequencies        After SCC, compute the numerical Hessian (FD of the multipole-on analytical gradient, ~6N gradient calls) and report vibrational frequencies. Molecular only. Writes <input>_freq.json with the frequencies and normal modes.
  --freq-step FLOAT           Hessian FD step size in Bohr (default 0.005).
  --no-project-tr-rot{false}  Disable translation/rotation projection of the mass-weighted Hessian (default on).
  -o,--output TEXT ...        Wavefunction output formats (json, fchk; default json). Writes `<input>.owf.<fmt>` (and `<input>_opt.owf.<fmt>` with --opt). Periodic inputs save a Γ-only central-cell snapshot. Pass an empty value to disable.
```

<small>From `occ 0.10.0 (fd5fdef4b)`.</small>
