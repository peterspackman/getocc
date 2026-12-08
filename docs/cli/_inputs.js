// Example inputs shared by the CLI reference pages, seeded into the
// in-browser filesystem by <InteractiveCommand inputFiles=...>.

export const water = `3
water
O   -0.7021961  -0.0560603   0.0099423
H   -1.0221932   0.8467758  -0.0114887
H    0.2575211   0.0421215   0.0052190`;

// Urea, asymmetric unit only (listing symmetry copies makes occ warn about disorder).
export const urea = `data_urea
_symmetry_space_group_name_H-M   'P -4 21 m'
_symmetry_Int_Tables_number      113
loop_
_symmetry_equiv_pos_site_id
_symmetry_equiv_pos_as_xyz
1 x,y,z
2 -y,x,-z
3 -x,-y,z
4 y,-x,-z
5 1/2-x,1/2+y,-z
6 1/2+y,1/2+x,z
7 1/2+x,1/2-y,-z
8 1/2-y,1/2-x,z
_cell_length_a                   5.582
_cell_length_b                   5.582
_cell_length_c                   4.686
_cell_angle_alpha                90
_cell_angle_beta                 90
_cell_angle_gamma                90
loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
C1 C 0.00000 0.50000 0.32720
H1 H 0.26900 0.76900 0.27900
H2 H 0.14200 0.64200 -0.02800
N1 N 0.14550 0.64550 0.18000
O1 O 0.00000 0.50000 0.59660`;

// Urea's elastic tensor (Voigt, GPa) from GFN2-xTB pair energies, for occ elastic.
export const elasticTensor = `29.84 16.93 12.69 0 0 0
16.93 29.84 12.69 0 0 0
12.69 12.69 99.32 0 0 0
0 0 0 10.26 0 0
0 0 0 0 10.26 0
0 0 0 0 0 30.68
`;


// One urea molecule from urea.cif, and its 16 neighbours: every molecule with an atom
// within 4.5 Å of it, taken from `occ dimers urea.cif -r 6 --json`. A Hirshfeld surface
// computed in this environment matches one computed with all 36 neighbours out to 6 Å.
export const ureaMolecule = `8
urea, from urea.cif
C 0.000000 2.791000 1.533259
H -1.501558 1.289442 1.307394
H 1.501558 4.292558 1.307394
H -0.792644 1.998356 -0.131208
H 0.792644 3.583644 -0.131208
N -0.812181 1.978819 0.843480
N 0.812181 3.603181 0.843480
O 0.000000 2.791000 2.795668`;

export const ureaEnvironment = `128
urea: the 16 neighbours with an atom within 4.5 A
C -2.791000 0.000000 3.152741
H -4.292558 1.501558 3.378606
H -1.289442 -1.501558 3.378606
H -3.583644 0.792644 4.817208
H -1.998356 -0.792644 4.817208
N -3.603181 0.812181 3.842520
N -1.978819 -0.812181 3.842520
O -2.791000 0.000000 1.890332
C 2.791000 0.000000 3.152741
H 1.289442 1.501558 3.378606
H 4.292558 -1.501558 3.378606
H 1.998356 0.792644 4.817208
H 3.583644 -0.792644 4.817208
N 1.978819 0.812181 3.842520
N 3.603181 -0.812181 3.842520
O 2.791000 0.000000 1.890332
C 2.791000 5.582000 3.152741
H 1.289442 7.083558 3.378606
H 4.292558 4.080442 3.378606
H 1.998356 6.374644 4.817208
H 3.583644 4.789356 4.817208
N 1.978819 6.394181 3.842520
N 3.603181 4.769819 3.842520
O 2.791000 5.582000 1.890332
C -2.791000 5.582000 3.152741
H -4.292558 7.083558 3.378606
H -1.289442 4.080442 3.378606
H -3.583644 6.374644 4.817208
H -1.998356 4.789356 4.817208
N -3.603181 6.394181 3.842520
N -1.978819 4.769819 3.842520
O -2.791000 5.582000 1.890332
C -0.000000 2.791000 -3.152741
H -1.501558 1.289442 -3.378606
H 1.501558 4.292558 -3.378606
H -0.792644 1.998356 -4.817208
H 0.792644 3.583644 -4.817208
N -0.812181 1.978819 -3.842520
N 0.812181 3.603181 -3.842520
O 0.000000 2.791000 -1.890332
C 0.000000 2.791000 6.219259
H -1.501558 1.289442 5.993394
H 1.501558 4.292558 5.993394
H -0.792644 1.998356 4.554792
H 0.792644 3.583644 4.554792
N -0.812181 1.978819 5.529480
N 0.812181 3.603181 5.529480
O 0.000000 2.791000 7.481668
C -2.791000 -0.000000 -1.533259
H -4.292558 1.501558 -1.307394
H -1.289442 -1.501558 -1.307394
H -3.583644 0.792644 0.131208
H -1.998356 -0.792644 0.131208
N -3.603181 0.812181 -0.843480
N -1.978819 -0.812181 -0.843480
O -2.791000 -0.000000 -2.795668
C 2.791000 -0.000000 -1.533259
H 1.289442 1.501558 -1.307394
H 4.292558 -1.501558 -1.307394
H 1.998356 0.792644 0.131208
H 3.583644 -0.792644 0.131208
N 1.978819 0.812181 -0.843480
N 3.603181 -0.812181 -0.843480
O 2.791000 -0.000000 -2.795668
C -2.791000 5.582000 -1.533259
H -4.292558 7.083558 -1.307394
H -1.289442 4.080442 -1.307394
H -3.583644 6.374644 0.131208
H -1.998356 4.789356 0.131208
N -3.603181 6.394181 -0.843480
N -1.978819 4.769819 -0.843480
O -2.791000 5.582000 -2.795668
C 2.791000 5.582000 -1.533259
H 1.289442 7.083558 -1.307394
H 4.292558 4.080442 -1.307394
H 1.998356 6.374644 0.131208
H 3.583644 4.789356 0.131208
N 1.978819 6.394181 -0.843480
N 3.603181 4.769819 -0.843480
O 2.791000 5.582000 -2.795668
C -5.582000 -2.791000 1.533259
H -7.083558 -4.292558 1.307394
H -4.080442 -1.289442 1.307394
H -6.374644 -3.583644 -0.131208
H -4.789356 -1.998356 -0.131208
N -6.394181 -3.603181 0.843480
N -4.769819 -1.978819 0.843480
O -5.582000 -2.791000 2.795668
C 5.582000 8.373000 1.533259
H 4.080442 6.871442 1.307394
H 7.083558 9.874558 1.307394
H 4.789356 7.580356 -0.131208
H 6.374644 9.165644 -0.131208
N 4.769819 7.560819 0.843480
N 6.394181 9.185181 0.843480
O 5.582000 8.373000 2.795668
C -5.582000 2.791000 1.533259
H -7.083558 1.289442 1.307394
H -4.080442 4.292558 1.307394
H -6.374644 1.998356 -0.131208
H -4.789356 3.583644 -0.131208
N -6.394181 1.978819 0.843480
N -4.769819 3.603181 0.843480
O -5.582000 2.791000 2.795668
C -0.000000 -2.791000 1.533259
H -1.501558 -4.292558 1.307394
H 1.501558 -1.289442 1.307394
H -0.792644 -3.583644 -0.131208
H 0.792644 -1.998356 -0.131208
N -0.812181 -3.603181 0.843480
N 0.812181 -1.978819 0.843480
O 0.000000 -2.791000 2.795668
C 0.000000 8.373000 1.533259
H -1.501558 6.871442 1.307394
H 1.501558 9.874558 1.307394
H -0.792644 7.580356 -0.131208
H 0.792644 9.165644 -0.131208
N -0.812181 7.560819 0.843480
N 0.812181 9.185181 0.843480
O 0.000000 8.373000 2.795668
C 5.582000 2.791000 1.533259
H 4.080442 1.289442 1.307394
H 7.083558 4.292558 1.307394
H 4.789356 1.998356 -0.131208
H 6.374644 3.583644 -0.131208
N 4.769819 1.978819 0.843480
N 6.394181 3.603181 0.843480
O 5.582000 2.791000 2.795668`;


// Six predicted acetic acid structures from occ's tests (tests/data/compack), one data
// block each. acetic-a and acetic-b are the same packing in different cells.
export const aceticLandscape = `data_acetic-a
_cell_length_a 7.460106
_cell_length_b 4.504417
_cell_length_c 13.686060
_cell_angle_alpha 90.0000
_cell_angle_beta 136.8924
_cell_angle_gamma 90.0000
_space_group_IT_number 14
_space_group_name_H-M_alt 'P 1 21/c 1'
loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
C1_1 C 0.80978062 0.66482000 0.31474788
C2_1 C 0.65324641 0.78108589 0.16980084
H3_1 H 0.87394389 0.72080626 0.47649689
H4_1 H 0.71168037 0.66529309 0.12720923
H5_1 H 0.44559561 0.73953342 0.09661652
H6_1 H 0.68346872 1.01657672 0.17051732
O7_1 O 0.76659441 0.80368292 0.38071266
O8_1 O 0.96218102 0.45703460 0.36917739

loop_
_space_group_symop_id
_space_group_symop_operation_xyz
1 'x, y, z'
2 '-x, -y, -z'
3 '-x, y+1/2, -z+1/2'
4 'x, -y+1/2, z+1/2'

data_acetic-b
_cell_length_a 7.579476
_cell_length_b 4.367129
_cell_length_c 10.793504
_cell_angle_alpha 90.0000
_cell_angle_beta 61.8885
_cell_angle_gamma 90.0000
_space_group_IT_number 14
_space_group_name_H-M_alt 'P 1 21/c 1'
loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
C1_1 C 0.68064221 0.33765254 0.81695569
C2_1 C 0.81526077 0.22284969 0.67395207
H3_1 H 0.42083433 0.28040045 0.97266380
H4_1 H 0.94977434 0.36103892 0.62928989
H5_1 H 0.86213407 -0.01080126 0.67528145
H6_1 H 0.74773668 0.23667848 0.60526025
O7_1 O 0.50609376 0.19804728 0.87815573
O8_1 O 0.72520662 0.53864526 0.87561081

loop_
_space_group_symop_id
_space_group_symop_operation_xyz
1 'x, y, z'
2 '-x, -y, -z'
3 '-x, y+1/2, -z+1/2'
4 'x, -y+1/2, z+1/2'

data_acetic-carboxyl-a
_klasp_name final-fix
_klasp_generator QR
_klasp_seed 10866
_klasp_stage 2
_cell_length_a 7.463067
_cell_length_b 7.869394
_cell_length_c 5.464891
_cell_angle_alpha 90.0000
_cell_angle_beta 74.0379
_cell_angle_gamma 90.0000
_cell_volume 308.5773
_cell_formula_units_Z 4
_exptl_crystal_density_diffrn 1.2926
_space_group_IT_number 14
_space_group_name_H-M_alt 'P 1 21/c 1'
_space_group_crystal_system monoclinic
_chemical_formula_sum 'C2 H4 O2'
_klasp_energy_kj_per_mol -54.527178
_ccdc_csp_density_calc 1.29262
_ccdc_csp_simulation_type static
_ccdc_csp_simulation_temperature 0.0
_ccdc_csp_structure_clustering_method
'klasp online dedup: energy 5.0 kJ/mol and density 0.05 g/cm^3 bins, AMD L-inf 1.00 A, powder cosine 0.80, powder CDTW 10.0'
_ccdc_csp_classification_energy_lattice_absolute -54.5272
_ccdc_csp_classification_energy_lattice_relative 2.4122

loop_
_ccdc_csp_structure_optimisation_method
_ccdc_csp_structure_optimisation_force_field_name
_ccdc_csp_structure_optimisation_force_field_description
_ccdc_csp_structure_optimisation_software
_ccdc_csp_structure_optimisation_software_version
_ccdc_csp_structure_optimisation_stage
'Force field' klasp 'atom-atom exp-6 repulsion-dispersion with distributed multipole electrostatics' klasp 89311a6 F

loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
C1_1 C 0.69510544 0.52592052 0.67155976
C2_1 C 0.82725732 0.52818098 0.82986379
H3_1 H 0.49550649 0.65116018 0.60202696
H4_1 H 0.90785841 0.41185514 0.79579438
H5_1 H 0.92606803 0.63172619 0.77885080
H6_1 H 0.75678484 0.53589626 1.03122391
O7_1 O 0.58114512 0.65709559 0.71000392
O8_1 O 0.69163030 0.41584901 0.51588347

loop_
_space_group_symop_id
_space_group_symop_operation_xyz
1 'x, y, z'
2 '-x, -y, -z'
3 '-x, y+1/2, -z+1/2'
4 'x, -y+1/2, z+1/2'


data_acetic-carboxyl-b
_klasp_name final-fix
_klasp_generator QR
_klasp_seed 13204
_klasp_stage 2
_cell_length_a 8.437104
_cell_length_b 8.064743
_cell_length_c 5.494427
_cell_angle_alpha 90.0000
_cell_angle_beta 63.4801
_cell_angle_gamma 90.0000
_cell_volume 334.5201
_cell_formula_units_Z 4
_exptl_crystal_density_diffrn 1.1924
_space_group_IT_number 14
_space_group_name_H-M_alt 'P 1 21/c 1'
_space_group_crystal_system monoclinic
_chemical_formula_sum 'C2 H4 O2'
_klasp_energy_kj_per_mol -51.768004
_ccdc_csp_density_calc 1.19238
_ccdc_csp_simulation_type static
_ccdc_csp_simulation_temperature 0.0
_ccdc_csp_structure_clustering_method
'klasp online dedup: energy 5.0 kJ/mol and density 0.05 g/cm^3 bins, AMD L-inf 1.00 A, powder cosine 0.80, powder CDTW 10.0'
_ccdc_csp_classification_energy_lattice_absolute -51.7680
_ccdc_csp_classification_energy_lattice_relative 5.1713

loop_
_ccdc_csp_structure_optimisation_method
_ccdc_csp_structure_optimisation_force_field_name
_ccdc_csp_structure_optimisation_force_field_description
_ccdc_csp_structure_optimisation_software
_ccdc_csp_structure_optimisation_software_version
_ccdc_csp_structure_optimisation_stage
'Force field' klasp 'atom-atom exp-6 repulsion-dispersion with distributed multipole electrostatics' klasp 89311a6 F

loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
C1_1 C 0.32641823 0.98272888 0.37745191
C2_1 C 0.19125638 0.96406318 0.66332943
H3_1 H 0.38558753 1.11319990 0.05851234
H4_1 H 0.22411105 0.85606492 0.74890158
H5_1 H 0.19026235 1.06872919 0.78743028
H6_1 H 0.05938323 0.94713094 0.68024270
O7_1 O 0.29331533 1.10472014 0.24739571
O8_1 O 0.45855340 0.89656915 0.26960013

loop_
_space_group_symop_id
_space_group_symop_operation_xyz
1 'x, y, z'
2 '-x, -y, -z'
3 '-x, y+1/2, -z+1/2'
4 'x, -y+1/2, z+1/2'


data_acetic-edge-a
_klasp_name final-fix
_klasp_generator QR
_klasp_seed 9580
_klasp_stage 2
_cell_length_a 4.903111
_cell_length_b 9.037030
_cell_length_c 8.681435
_cell_angle_alpha 90.0000
_cell_angle_beta 120.2028
_cell_angle_gamma 90.0000
_cell_volume 332.4516
_cell_formula_units_Z 4
_exptl_crystal_density_diffrn 1.1998
_space_group_IT_number 14
_space_group_name_H-M_alt 'P 1 21/c 1'
_space_group_crystal_system monoclinic
_chemical_formula_sum 'C2 H4 O2'
_klasp_energy_kj_per_mol -54.412945
_ccdc_csp_density_calc 1.19980
_ccdc_csp_simulation_type static
_ccdc_csp_simulation_temperature 0.0
_ccdc_csp_structure_clustering_method
'klasp online dedup: energy 5.0 kJ/mol and density 0.05 g/cm^3 bins, AMD L-inf 1.00 A, powder cosine 0.80, powder CDTW 10.0'
_ccdc_csp_classification_energy_lattice_absolute -54.4129
_ccdc_csp_classification_energy_lattice_relative 2.5264

loop_
_ccdc_csp_structure_optimisation_method
_ccdc_csp_structure_optimisation_force_field_name
_ccdc_csp_structure_optimisation_force_field_description
_ccdc_csp_structure_optimisation_software
_ccdc_csp_structure_optimisation_software_version
_ccdc_csp_structure_optimisation_stage
'Force field' klasp 'atom-atom exp-6 repulsion-dispersion with distributed multipole electrostatics' klasp 89311a6 F

loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
C1_1 C 0.92615350 0.60213105 0.78534301
C2_1 C 0.88324412 0.67653215 0.62271784
H3_1 H 0.69791735 0.50878065 0.88335459
H4_1 H 1.11071243 0.71630240 0.64834958
H5_1 H 0.79833214 0.60111507 0.51098585
H6_1 H 0.72410024 0.77003854 0.58483168
O7_1 O 0.66022358 0.55741473 0.77304816
O8_1 O 1.18171158 0.58077146 0.91856431

loop_
_space_group_symop_id
_space_group_symop_operation_xyz
1 'x, y, z'
2 '-x, -y, -z'
3 '-x, y+1/2, -z+1/2'
4 'x, -y+1/2, z+1/2'


data_acetic-edge-b
_klasp_name final-fix
_klasp_generator QR
_klasp_seed 4146
_klasp_stage 2
_cell_length_a 4.934866
_cell_length_b 7.542349
_cell_length_c 9.760212
_cell_angle_alpha 90.0000
_cell_angle_beta 118.9346
_cell_angle_gamma 90.0000
_cell_volume 317.9324
_cell_formula_units_Z 4
_exptl_crystal_density_diffrn 1.2546
_space_group_IT_number 14
_space_group_name_H-M_alt 'P 1 21/c 1'
_space_group_crystal_system monoclinic
_chemical_formula_sum 'C2 H4 O2'
_klasp_energy_kj_per_mol -54.388753
_ccdc_csp_density_calc 1.25459
_ccdc_csp_simulation_type static
_ccdc_csp_simulation_temperature 0.0
_ccdc_csp_structure_clustering_method
'klasp online dedup: energy 5.0 kJ/mol and density 0.05 g/cm^3 bins, AMD L-inf 1.00 A, powder cosine 0.80, powder CDTW 10.0'
_ccdc_csp_classification_energy_lattice_absolute -54.3888
_ccdc_csp_classification_energy_lattice_relative 2.5506

loop_
_ccdc_csp_structure_optimisation_method
_ccdc_csp_structure_optimisation_force_field_name
_ccdc_csp_structure_optimisation_force_field_description
_ccdc_csp_structure_optimisation_software
_ccdc_csp_structure_optimisation_software_version
_ccdc_csp_structure_optimisation_stage
'Force field' klasp 'atom-atom exp-6 repulsion-dispersion with distributed multipole electrostatics' klasp 89311a6 F

loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
C1_1 C 0.58363217 0.07851850 0.70664436
C2_1 C 0.63051157 0.12026152 0.86482948
H3_1 H 0.79751877 0.00036540 0.59875077
H4_1 H 0.41498293 0.17052523 0.85343498
H5_1 H 0.68854386 0.00346427 0.93819948
H6_1 H 0.80792867 0.21973954 0.92370648
O7_1 O 0.83745662 0.02666669 0.70556732
O8_1 O 0.33461386 0.08741707 0.58725405

loop_
_space_group_symop_id
_space_group_symop_operation_xyz
1 'x, y, z'
2 '-x, -y, -z'
3 '-x, y+1/2, -z+1/2'
4 'x, -y+1/2, z+1/2'
`;
