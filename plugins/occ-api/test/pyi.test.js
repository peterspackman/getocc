// Run with: bun test plugins/occ-api
import { describe, expect, test } from 'bun:test';
import { attachPySigs, parsePyi, simplifyPyType } from '../pyi';

const stub = `from typing import Annotated, overload
import numpy
from numpy.typing import NDArray

class Molecule:
    @overload
    def __init__(self, arg0: Annotated[NDArray[numpy.int32], dict(shape=(None,), order='C')], arg1: Annotated[NDArray[numpy.float64], dict(shape=(3, None), order='F')], /) -> None: ...

    @overload
    def __init__(self, atoms: list[Atom]) -> None: ...

    def __len__(self) -> int: ...

    def elements(self) -> list[Element]: ...

    @property
    def charge(self) -> int:
        """Net charge in electrons."""

    @charge.setter
    def charge(self, arg: int, /) -> None: ...

    @staticmethod
    def from_xyz_file(filename: str) -> Molecule:
        """
        Read a molecule
        from an xyz file.
        """

    def translate(self, arg: Annotated[NDArray[numpy.float64], dict(shape=(3), order='C')], /) -> None: ...

def set_log_level(level: int) -> None:
    """Set the log level"""

class Atom:
    pass
`;

const stubs = parsePyi(stub);
const mol = stubs.get('Molecule');

describe('parsePyi', () => {
  test('constructors collect their overloads, without self or /', () => {
    expect(mol.get('__init__')).toEqual({
      kind: 'ctor',
      sigs: [{ params: 'arg0: ndarray[int32, (N,)], arg1: ndarray[float64, (3, N)]' }, { params: 'atoms: list[Atom]' }],
    });
  });

  test('dunders other than __init__ are skipped', () => {
    expect(mol.has('__len__')).toBe(false);
  });

  test('methods and returns', () => {
    expect(mol.get('elements')).toEqual({ kind: 'method', sigs: [{ params: '', returns: 'list[Element]' }] });
    expect(mol.get('translate').sigs).toEqual([{ params: 'arg: ndarray[float64, (3,)]' }]);
  });

  test('properties take the getter type and docstring; setters are folded in', () => {
    expect(mol.get('charge')).toEqual({ kind: 'property', sigs: [{ returns: 'int' }], doc: 'Net charge in electrons.' });
  });

  test('static methods keep their first parameter; multi-line docstrings', () => {
    expect(mol.get('from_xyz_file')).toEqual({
      kind: 'static',
      sigs: [{ params: 'filename: str', returns: 'Molecule' }],
      doc: 'Read a molecule\nfrom an xyz file.',
    });
  });

  test('module functions', () => {
    expect(stubs.get('').get('set_log_level')).toEqual({ kind: 'function', sigs: [{ params: 'level: int' }], doc: 'Set the log level' });
  });

  test('a class after a function is still a class', () => {
    expect(stubs.has('Atom')).toBe(true);
  });
});

describe('simplifyPyType', () => {
  test.each([
    ["Annotated[NDArray[numpy.float64], dict(shape=(3, None), order='F')]", 'ndarray[float64, (3, N)]'],
    ["Annotated[NDArray[numpy.float64], dict(shape=(None, None), order='F')]", 'ndarray[float64, (N, N)]'],
    ["Annotated[NDArray[numpy.float64], dict(order='C')]", 'ndarray[float64]'],
    ['occpy._occpy.Molecule', 'Molecule'],
    ['collections.abc.Sequence[int]', 'Sequence[int]'],
  ])('%s', (input, expected) => {
    expect(simplifyPyType(input)).toBe(expected);
  });
});

test('attachPySigs puts stub signatures on Python bindings', () => {
  const model = { version: '0', compounds: {
    'occ/core/Molecule': { id: 'occ/core/Molecule', kind: 'class', name: 'occ::core::Molecule', brief: [], details: [], bindings: { py: 'occpy.Molecule' },
      members: [{ id: 'charge', kind: 'function', name: 'charge', type: [], params: [], qualifiers: '', brief: [], details: [], line: 1, bindings: [{ lang: 'py', name: 'charge', kind: 'property' }, { lang: 'js', name: 'charge', kind: 'property' }] }],
      extras: [{ lang: 'py', name: 'from_xyz_file', kind: 'static' }] },
    'occ': { id: 'occ', kind: 'namespace', name: 'occ', brief: [], details: [], members: [], extras: [{ lang: 'py', name: 'occpy.set_log_level', kind: 'function' }] },
  } };
  expect(attachPySigs(model, stubs)).toEqual({ matched: 3, missing: 0 });
  const [py, js] = model.compounds['occ/core/Molecule'].members[0].bindings;
  expect(py).toMatchObject({ sigs: [{ returns: 'int' }], doc: 'Net charge in electrons.' });
  expect(js.sigs).toBeUndefined();
  expect(model.compounds.occ.extras[0].sigs).toEqual([{ params: 'level: int' }]);
});
