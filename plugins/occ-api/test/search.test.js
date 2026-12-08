// Run with: bun test plugins/occ-api
import { describe, expect, test } from 'bun:test';
import { join } from 'node:path';
import { extractApi } from '../extract';
import { buildSearchIndex, search } from '../search';

const index = buildSearchIndex(extractApi(join(import.meta.dir, 'fixtures/xml'), '0.10.0'));
const labels = (q) => search(index, q).map((h) => h.label);

describe('search', () => {
  test('exact class name first', () => {
    expect(search(index, 'element')[0]).toMatchObject({ label: 'Element', path: '/api/core/Element', scope: 'occ::core' });
  });

  test('members link to their anchor', () => {
    expect(search(index, 'from_fchk')[0]).toMatchObject({ label: 'Wavefunction::from_fchk', path: '/api/qm/Wavefunction#from_fchk' });
  });

  test('namespace functions are labelled by name alone', () => {
    expect(search(index, 'distance')[0]).toMatchObject({ label: 'distance', scope: 'occ::core', path: '/api/core#distance' });
  });

  test('prefix beats substring', () => {
    expect(labels('ma')).toEqual(['Element::mass']);
    expect(labels('ss')).toEqual(['Element::mass']);
  });

  test('qualified queries filter by scope', () => {
    expect(labels('Wavefunction::from')).toEqual(['Wavefunction::from_fchk']);
    expect(labels('core::from')).toEqual([]);
    expect(labels('qm.Wave')).toEqual(['Wavefunction']);
  });

  test('overloads appear once', () => {
    expect(labels('Element').filter((l) => l === 'Element::Element')).toHaveLength(1);
  });

  test('bound names find the C++ member', () => {
    const model = extractApi(join(import.meta.dir, 'fixtures/xml'), '0.10.0');
    model.compounds['occ/qm/Wavefunction'].members[0].bindings = [{ lang: 'js', name: 'fromFchk', kind: 'static' }];
    const hits = search(buildSearchIndex(model), 'fromfchk');
    expect(hits[0]).toMatchObject({ label: 'Wavefunction::fromFchk', kind: 'JS function', path: '/api/qm/Wavefunction#from_fchk' });
  });

  test('a member and its binding are one hit', () => {
    const model = extractApi(join(import.meta.dir, 'fixtures/xml'), '0.10.0');
    model.compounds['occ/qm/Wavefunction'].members[0].bindings = [{ lang: 'js', name: 'fromFchk', kind: 'static' }];
    expect(search(buildSearchIndex(model), 'from').map((h) => h.label)).toEqual(['Wavefunction::from_fchk']);
  });

  test('names only in the bindings link to that section', () => {
    const model = extractApi(join(import.meta.dir, 'fixtures/xml'), '0.10.0');
    model.compounds['occ/qm/Wavefunction'].extras = [
      { lang: 'py', name: 'total_energy', kind: 'property' },
      { lang: 'py', name: 'total_charge', kind: 'property' },
    ];
    expect(search(buildSearchIndex(model), 'total').map((h) => [h.label, h.path])).toEqual([
      ['Wavefunction::total_charge', '/api/qm/Wavefunction#bindings-only'],
      ['Wavefunction::total_energy', '/api/qm/Wavefunction#bindings-only'],
    ]);
  });

  test('snake_case and camelCase find each other', () => {
    expect(labels('fromFchk')).toEqual(['Wavefunction::from_fchk']);
  });

  test('empty query, no hits', () => {
    expect(search(index, '  ')).toEqual([]);
  });
});
