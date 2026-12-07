```text
Run a Lua script with the `occ` module preloaded. Mirrors the API exposed by the Python (`occpy`) and JS (`occjs`) bindings. If no script path is given, reads the script body from stdin.
Usage: occ lua [OPTIONS] [script] [script_args...]

Positionals:
  script TEXT                 Path to a Lua script (omit to read from stdin)
  script_args TEXT ...        Arguments passed to the script (see `arg` global)

Options:
  -h,--help                   Print this help message and exit
  --help-all                  Show help for all sub commands
  -e,--execute TEXT ...       Execute a Lua statement before running the script. Repeatable.
```

<small>From `occ 0.10.0 (fd5fdef4b)`.</small>
