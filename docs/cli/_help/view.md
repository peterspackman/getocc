```text
view molecules and crystals in the terminal
Usage: occ view [OPTIONS] structures...

Positionals:
  structures TEXT ... REQUIRED
                              structure files: xyz for molecules, cif or res/ins for crystals

Options:
  -h,--help                   Print this help message and exit
  --help-all                  Show help for all sub commands
  --once                      render each structure to stdout and exit, instead of running interactively
  -d,--direction TEXT         view direction: a, b, c, x, y, z, a*, [uvw] or (hkl)
  --cols INT                  width in columns (default: the terminal's)
  --rows INT                  height in rows, for --once (default: the structure's shape)
  --style TEXT:{ball-and-stick,space-filling,wireframe} [ball-and-stick] 
  --shading TEXT:{auto,lit,toon,flat} [toon] 
                              toon (the default): flat bands and outlines; lit: smooth light; flat: constant colour
  --cells INT:INT in [1 - 5] [1] 
                              unit cells along each axis, for a crystal
  --line-width FLOAT:FLOAT in [0.5 - 8] [2] 
                              wireframe line width in half-block pixels ([ and ] adjust it)
  --blocks                    draw with half blocks, not inline images
  --256                       force 256-colour output
  --no-color                  disable colour
```

<small>From `occ 0.10.0 (fd5fdef4b)`.</small>
