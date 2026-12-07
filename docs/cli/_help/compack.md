```text
compare crystal packings by overlaying coordination clusters (COMPACK-style packing similarity)
Usage: occ compack [OPTIONS] structures...

Positionals:
  structures TEXT ... REQUIRED
                              crystal structures (cif, res/ins), every data block of a CIF its own; the first is the reference

Options:
  -h,--help                   Print this help message and exit
  --help-all                  Show help for all sub commands
  --method TEXT:{compack,rigid,overlay} [compack] 
                              compack: as published (distances between molecules in contact, within --distance-tolerance); rigid: every molecule fitted to one rigid body (klasp); overlay: per-molecule RMSD over each pair's own atoms (cebuns)
  -n,--neighbours INT:POSITIVE [15] 
                              molecules around the central one (COMPACK and Mercury use 15)
  --tolerance FLOAT [1]       rigid and overlay: per-molecule RMSD (Angstrom) within which a neighbour matches
  --distance-tolerance FLOAT [0.2] 
                              compack: relative tolerance on intermolecular distances
  --max-rmsd FLOAT [0]        a full match is the same packing only at a cluster RMSD up to this (Angstrom; 0: any)
  --radius FLOAT [14]         centroid search radius (Angstrom), widened as needed
  --all-atoms                 include hydrogens (by default only heavy atoms, unless they cannot fix a molecule's orientation)
  --inversion TEXT:{auto,on,off} [auto] 
                              overlays through an inversion: auto allows them when either crystal has an improper symmetry operation
  --matrix                    compare every pair, not only each against the first
  --view                      browse the comparisons with the reference in the terminal viewer, each cluster overlaid on the reference's
  --style TEXT:{ball-and-stick,space-filling,wireframe} [ball-and-stick] 
                              with --view, how molecules are drawn (s cycles them)
  --line-width FLOAT:FLOAT in [0.5 - 8] [2] 
                              with --view, wireframe line width in half-block pixels ([ and ] adjust it)
  --blocks                    with --view, draw with half blocks rather than inline images
  --json TEXT                 write the comparisons to this JSON file
```

<small>From `occ 0.10.0 (fd5fdef4b)`.</small>
