```text
Perform an SCF on a molecular geometry
Usage: occ scf [OPTIONS] input [method_name] [basis_name]

Positionals:
  input TEXT:FILE REQUIRED    input file
  method_name TEXT            method name
  basis_name TEXT             basis set name

Options:
  -h,--help                   Print this help message and exit
  --help-all                  Show help for all sub commands
  --help-expert               show advanced / expert tuning options and exit
  --geometry-filename,--geometry_filename TEXT:FILE REQUIRED
                              input file
  --method TEXT               method name
  --basis TEXT                basis set name
  -c,--charge FLOAT           system net charge
  -o,--output TEXT ...        output formats
  --multiplicity INT          system multiplicity
  -u,--unrestricted           use unrestricted SCF
  --driver TEXT               calculation: energy (default), opt (geometry optimization), ts (transition state: first-order saddle point, then frequencies), neb (nudged elastic band to --product) or grad (energy and nuclear gradient); overrides the input file
  --basis-set-directory,--basis_set_directory TEXT
                              override basis set directory
  --scf-maxiter,--scf_maxiter,--maxiter INT:POSITIVE
                              maximum number of SCF iterations
  --guess auto|core|soad|sap|atomic
                              SCF initial guess: auto (default; SOAD where the minimal basis covers every element, converged atomic densities otherwise) | core (bare core Hamiltonian) | soad | sap (superposition of atomic potentials; no ECP support) | atomic (one small SCF per element)
  --density                   mp2 / ccsd / ccsd(t): compute the correlated one-particle density (relaxed for MP2, unrelaxed Lambda density for CC) and use its natural orbitals for the written wavefunction and the printed properties. Closed-shell RHF only.
  --spherical                 use spherical basis sets
  --point-charges,--point_charge_file TEXT:FILE
                              file listing point charges
  --chelpg TEXT               Filename for CHELPG charges


Expert (advanced tuning):
  --integral-precision,--integral_precision FLOAT
                              cutoff for integral screening
  --direct-df,--use-direct-df-kernels,--use_direct_df_kernels
                              direct density fitting: store no 3-centre integrals (J by Split-RI-J, DF exchange recomputed each iteration)
  --split-ri-j,--split_ri_j   use Split-RI-J for Coulomb matrix (Neese 2003)
  --cosx                      force COSX seminumerical exchange (see --ri cosx)
  --cosx-grid ENUM:value in {1->0,2->1,3->2,grid1->0,grid2->1,grid3->2} OR {0,1,2,0,1,2}
                              COSX on a single fixed grid: 1=Grid1 (fast), 2=Grid2, 3=Grid3 (accurate); default is ORCA's schedule (1 -> 2, final energy on 3)
  --cosx-screen-threshold FLOAT
                              COSX shell screening threshold (default 1e-4)
  --cosx-margin FLOAT         COSX geometric margin in Bohr (default 1.0)
  --cosx-f-threshold FLOAT    COSX shell-pair screening cutoff (default 1e-7)
  --df-auto-threshold FLOAT   Cholesky threshold for the 'auto' auxiliary basis (default: 1e-4)
  --xc-screen-threshold,--xc_screen_threshold FLOAT
                              DFT XC per-batch shell screening tolerance (default 1e-10, larger = more screening/faster, <=0 disables)
  --dft-grid-max-angular,--dft_grid_max_angular UINT
                              maximum angular grid points for DFT integration
  --dft-grid-min-angular,--dft_grid_min_angular UINT
                              minimum angular grid points for DFT integration
  --dft-grid-radial-precision,--dft_grid_radial_precision FLOAT
                              radial precision for DFT integration
  --dft-grid-reduce-light-elements,--dft_grid_reduce_light_elements BOOLEAN
                              use a reduced radial grid for first-row elements
  --mp2-thc-c FLOAT           THC interpolation rank = c * nbf for --mp2-backend thc (default: 6)
  --mp2-thc-method TEXT       MP2 THC ISDF point selector: cholesky | qr (default: cholesky)
  --mp2-laplace-points INT    Laplace quadrature points for the THC-MP2 denominator (default: 14)
  --ccsd-thc-c FLOAT          THC interpolation rank = c * nbf for --ccsd-backend thc (default: 6 = sub-mHa sweet spot; cost ~ c^2)
  --ccsd-thc-method TEXT      THC ISDF point selector: cholesky | qr (default: cholesky)
  --ccsd-thc-grid-angular INT THC candidate-grid max angular points (default: 110; raise for a finer ISDF grid)
  --ccsd-thc-grid-radial FLOAT
                              THC candidate-grid radial precision (default: 1e-7; lower = more radial points)
  --orbital-smearing-sigma,--orbital_smearing_sigma FLOAT
                              Orbital smearing sigma
  --xdm-a1,--xdm_a1 FLOAT     a1 parameter for XDM
  --xdm-a2,--xdm_a2 FLOAT     a2 parameter for XDM
  --opt-gradient-precision,--opt_gradient_precision FLOAT
                              Gradient integral precision near convergence
  --opt-early-gradient-precision,--opt_early_gradient_precision FLOAT
                              Looser gradient integral precision for early steps
  --opt-tight-threshold,--opt_tight_threshold FLOAT
                              Energy change threshold to switch to tight gradient precision (Hartree)


Density fitting / acceleration:
  --ri auto|none|jk|cosx      SCF acceleration: auto (default; DF-J everywhere, DF-K below and COSX above an nbf crossover for exact exchange) | none (conventional) | jk (force DF) | cosx (force DF-J + COSX-K)
  -d,--aux,--df-basis,--df_basis,--density_fitting_basis TEXT
                              SCF (J/K) auxiliary basis; 'auto' generates one. Default: matched to the orbital basis.
  --corr-aux,--ri-basis TEXT  correlation (RI/C) auxiliary basis for MP2/CCSD. Default: matched to the orbital basis.
  --df-max-memory FLOAT:NONNEGATIVE
                              memory in GiB for the stored 3-centre DF integrals (default: 0.5); under --ri auto, exact exchange switches to COSX when they do not fit


MP2:
  --mp2-backend TEXT          MP2 integral backend: auto (RI if --ri-basis else conventional) | ri/df (RI-MP2) | thc (LS-THC-MP2). The method name may also request it, e.g. ri-mp2 / thc-mp2. RI/THC use --ri-basis, else a matched correlation aux is chosen.
  --mp2-spin-scaling TEXT     MP2 spin-component scaling: none | scs | sos
  --mp2-max-memory FLOAT      MP2 memory budget in GiB (controls occupied blocking and whether the 3-center store is used; default: 1.0)


Coupled cluster:
  --ccsd-backend TEXT         CCSD(T) integral backend: exact | df (= ri) | thc. The method name may also request it, e.g. ri-ccsd(t) / thc-ccsd(t). df/thc use --ri-basis, else a matched correlation aux is chosen.
  --ccsd-frozen-core INT      CCSD(T) frozen core orbitals: -1 auto (chemical core, default), 0 all-electron, N freeze N lowest
  --density-local             ccsd / ccsd(t) with --density: the cluster-in-molecule (local) density instead of the canonical one
  --ccsd-max-memory FLOAT     CCSD(T) integral-build memory budget in GiB (default: 1.0)


Solvation & dispersion:
  -s,--solvent,--solvent_name TEXT
                              Solvent name
  -f,--solvent-file,--solvent_file TEXT
                              file to write solvent surface
  --solvent-radii-scaling,--solvent_radii_scaling,--draco
                              use DRACO for radii scaling
  --xdm                       use XDM dispersion correction


Geometry optimization & frequencies:
  --opt-gradient-max,--opt_gradient_max FLOAT
                              Maximum internal-coordinate gradient for convergence (Ha/Bohr, Ha/rad for angles)
  --opt-gradient-rms,--opt_gradient_rms FLOAT
                              RMS internal-coordinate gradient for convergence (Ha/Bohr, Ha/rad for angles)
  --opt-step-max,--opt_step_max FLOAT
                              Maximum internal-coordinate step for convergence (Bohr, rad for angles)
  --opt-step-rms,--opt_step_rms FLOAT
                              RMS internal-coordinate step for convergence (Bohr, rad for angles)
  --opt-energy-change,--opt_energy_change FLOAT
                              Energy change threshold for convergence (Hartree), with --opt-use-energy
  --opt-use-energy,--opt_use_energy
                              Use energy change as convergence criterion
  --optimizer TEXT:{tric,cartesian,lbfgs}
                              Geometry optimizer: tric (trust-region Newton in TRIC coordinates, default), cartesian (the same in Cartesians) or lbfgs
  --lbfgs-memory,--lbfgs_memory INT
                              L-BFGS correction pairs kept
  --lbfgs-max-step,--lbfgs_max_step FLOAT
                              L-BFGS largest atomic displacement per step (Bohr)
  --lbfgs-no-precondition{false},--lbfgs_no_precondition{false}
                              L-BFGS: use (s.y/y.y) I rather than the model Hessian as H0
  --opt-max-iterations,--opt_max_iterations INT
                              Maximum number of optimization steps
  --opt-write-wavefunctions,--opt_write_wavefunctions
                              Write wavefunction at each optimization step
  --opt-step-log,--opt_step_log
                              Write per-step geometry and gradient to occ_step_log.txt
  --ts-mode,--ts_mode INT     Transition state search: the mode to maximise along at the start, counting internal modes from the lowest (0)
  --frequencies,--freq        Compute vibrational frequencies after geometry optimization
  --hessian-method,--hessian_method TEXT:{auto,analytic,fd}
                              Hessian for frequencies: auto (analytic where supported, else finite differences), analytic, or fd
  --project-tr-rot,--project_tr_rot
                              Project translations and rotations out of the Hessian (always on with a solvent)


Nudged elastic band (--driver neb):
  --product TEXT              Product geometry (xyz, the same atoms in the same order as the input)
  --neb-images,--neb_images INT
                              Images between the endpoints
  --neb-spring,--neb_spring FLOAT
                              Spring constant (Hartree/Bohr^2)
  --neb-force-max,--neb_force_max FLOAT
                              Converged when no atom of an image other than the climbing one feels a NEB force above this (Hartree/Bohr)
  --neb-climbing-force-max,--neb_climbing_force_max FLOAT
                              Converged when no atom of the climbing image feels a force above this (Hartree/Bohr)
  --neb-max-iterations,--neb_max_iterations INT
                              Largest number of band iterations
  --neb-no-climbing{false},--neb_no_climbing{false}
                              No climbing image
  --neb-ts,--neb_ts           Refine the highest image to the transition state (from a computed Hessian, along the band), then frequencies
```

<small>From `occ 0.10.0 (fd5fdef4b)`.</small>
