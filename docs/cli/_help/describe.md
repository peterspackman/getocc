```text
compute atomic/molecular descriptors
Usage: occ describe [OPTIONS] structures...

Positionals:
  structures TEXT ... REQUIRED
                              input structure files: xyz for molecules, cif or res/ins for crystals

Options:
  -h,--help                   Print this help message and exit
  --help-all                  Show help for all sub commands
  --descriptor TEXT ...       Descriptors to compute, comma separated (steinhardt, rinse)
  --hash-words INT            Words in the RINSE hash; each carries 16 bits
  --fixed-uiso FLOAT:NONNEGATIVE
                              Give every atom this isotropic U (A^2) in place of its ADPs for RINSE, so structures with and without ADPs can be compared
  --json TEXT                 Write the RINSE descriptors and hashes to this JSON file, one record per structure (each data block of a CIF); a structure that fails is a record with an error
  --jsonl TEXT                As --json, streamed as JSON Lines: a header line, then one record per line as each structure is described
```

<small>From `occ 0.10.0 (fd5fdef4b)`.</small>
