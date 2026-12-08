---
sidebar_position: 1
---

# Introduction

**OCC** (Open Computational Chemistry) is a C++ library and command-line program for quantum
chemistry and crystallography: Hartree–Fock and DFT calculations, wavefunction analysis, and the
lattice energies and growth morphology of molecular crystals.

It ships as:

- `occ`, a command-line program for macOS, Linux and Windows ([releases](https://github.com/peterspackman/occ/releases))
- `occpy`, a Python package (`pip install occpy`)
- `@peterspackman/occjs`, a WebAssembly build for JavaScript, which this site runs

## How these tutorials work

The command blocks in these pages are live. Press **Run** and the command executes in your
browser: the OCC WebAssembly build is downloaded once (about 35 MB) and then runs in a web worker,
so the page stays responsive while it works. The status line under each block tells you what
happened and how long it took.

Files you edit or generate are kept in an in-memory filesystem that every block on the site
shares, so a wavefunction produced by one command can be read by the next, or by the next
tutorial. Nothing is uploaded anywhere, and the files are gone when you reload.

Every command is editable: change the functional or the basis set, press Enter, and compare.
The same commands work unchanged with the `occ` binary on your own machine.

The examples need a browser with SharedArrayBuffer support (current Chrome, Firefox, Safari and
Edge). If a block says it can't run, that is why.

## Tutorials

1. [Basic SCF calculations](./basic-scf-calculations): a DFT calculation on water, and how to read the output
2. [Wavefunction analysis](./wavefunction-analysis): electron density, electrostatic potential and orbitals as cube files
3. [Crystal lattice energies](./crystal-lattice-energies): interaction energies and the lattice energy of a molecular crystal
4. [Crystal growth and morphology](./crystal-growth-morphology): predicting crystal shape in vacuum and in solvent
5. [References](./references): how to cite OCC and the methods it implements

Every subcommand and option is in the [command line reference](./cli/overview). Prefer a shell?
[Open the terminal](/try) for the full command line in your browser.
