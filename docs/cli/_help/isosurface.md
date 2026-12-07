```text
compute molecular isosurfaces
Usage: occ isosurface [OPTIONS] geometry [environment]

Positionals:
  geometry TEXT REQUIRED      input geometry file (xyz)
  environment TEXT            environment geometry file (xyz)

Options:
  -h,--help                   Print this help message and exit
  --help-all                  Show help for all sub commands
  --kind TEXT                 surface kind
  --binary,--ascii{false}     Write binary/ascii file format (default binary)
  -w,--wavefunction TEXT      Wavefunction filename for geometry
  --wfn-rotation,--wfn_rotation FLOAT x 9
                              Rotation for supplied wavefunction (row major order)
  --wfn-translation,--wfn_translation FLOAT x 3
                              Translation for wavefunction (Angstrom)
  --properties,--additional_properties TEXT ...
                              Additional properties to compute
  --max-depth UINT            Maximum voxel depth
  --separation FLOAT          targt voxel separation (Angstrom)
  --edge-refine INT [2]       edge root-finding steps to refine vertex placement (0 = classic linear interpolation)
  --refine-sharp INT [0]      passes of adaptive refinement at sharp convex creases/corners (0 = off); projects new vertices onto the surface
  --refine-sharp-angle FLOAT [30] 
                              dihedral angle (deg) above which an edge is refined
  --improve-quality INT [0]   feature-preserving edge-flip passes to reduce slivers (0 = off); topology only, vertices unchanged
  --quality-feature-angle FLOAT [30] 
                              dihedral angle (deg) above which an edge is treated as a feature and never flipped
  --quality-relax FLOAT [0]   tangential relaxation factor in the quality pass (0 = flips only; ~0.5 redistributes vertices)
  --quality-collapse FLOAT [0] 
                              collapse edges shorter than this fraction of the median edge length to remove needle slivers (0 = off; ~0.5)
  --isovalue FLOAT ...        target isovalue(s)
  --orbitals TEXT             orbital indices (for orbital surfaces)
  --power FLOAT               power (for hs_exp and hs_rinv surfaces)
  -o,--output-template TEXT   template for output files (use {} for index placement)
  --background-density FLOAT  add background density to close surface
```

<small>From `occ 0.10.0 (fd5fdef4b)`.</small>
