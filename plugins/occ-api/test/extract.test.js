// Run with: bun test plugins/occ-api
import { describe, expect, test } from 'bun:test';
import { join } from 'node:path';
import { extractApi, isHidden } from '../extract';

const model = extractApi(join(import.meta.dir, 'fixtures/xml'), '0.10.0');
const element = model.compounds['occ/core/Element'];

describe('compounds', () => {
  test('one page per real class or namespace', () => {
    expect(Object.keys(model.compounds).sort()).toEqual([
      'occ/core',
      'occ/core/Element',
      'occ/core/Grid',
      'occ/qm/Wavefunction',
    ]);
  });

  test('only the occ namespace is documented', () => {
    expect(model.compounds['Eigen']).toBeUndefined();
  });

  test('internal names are hidden', () => {
    expect(['occ::mults::kernel_detail', 'occ::qm::impl::X', 'occ::core::detail', 'Eigen'].map(isHidden)).toEqual([true, true, true, true]);
    expect(['occ', 'occ::qm::Wavefunction', 'occ::details_view'].map(isHidden)).toEqual([false, false, false]);
  });

  test('detail namespaces are dropped', () => {
    expect(model.compounds['occ/core/detail']).toBeUndefined();
    expect(model.compounds['occ/core'].children).not.toContain('occ/core/detail');
  });

  test('a class imported by using-declarations keeps the namespace of its header', () => {
    const wfn = model.compounds['occ/qm/Wavefunction'];
    expect(wfn.name).toBe('occ::qm::Wavefunction');
    expect(wfn.aliases).toEqual(['occ::main::Wavefunction']);
  });

  test('records the header and line', () => {
    expect(element.file).toBe('include/occ/core/element.h');
    expect(element.line).toBe(25);
  });

  test('namespace lists its classes', () => {
    expect(model.compounds['occ/core'].children).toEqual(['occ/core/Element', 'occ/core/Grid']);
  });
});

describe('members', () => {
  test('private members are skipped', () => {
    expect(element.members.map((m) => m.name)).toEqual(['Element', 'mass']);
  });

  test('parameters carry types, defaults and their own docs', () => {
    const ctor = element.members[0];
    expect(ctor.params.map((p) => [p.name, p.type.join(''), p.default])).toEqual([
      ['string', 'const std::string &', undefined],
      ['exact_match', 'bool', 'false'],
    ]);
    expect(ctor.params[0].doc).toEqual([['p', null, 'the symbol or name']]);
  });

  test('qualifiers come from the args string', () => {
    expect(element.members[1].qualifiers).toBe('const');
  });

  test('return and note sections are separated from the details', () => {
    const mass = element.members[1];
    expect(mass.returns).toEqual([['p', null, 'the mass in amu']]);
    expect(mass.details).toEqual([['note', null, ['p', null, 'Standard abundance.']]]);
  });

  test('static functions are marked', () => {
    expect(model.compounds['occ/qm/Wavefunction'].members[0].static).toBe(true);
  });

  test('variables keep their initializer', () => {
    const values = model.compounds['occ/core/Grid'].members[0];
    expect(values.kind).toBe('variable');
    expect(values.initializer).toBe('= {}');
  });
});

describe('docs and links', () => {
  test('brief keeps inline code and links to the canonical page', () => {
    expect(element.members[0].brief).toEqual([
      ['p', null, 'Construct an ', ['ref', { to: 'occ/core/Element' }, 'Element'], ' from its ', ['code', null, 'symbol'], ' or name.'],
    ]);
  });

  test('a link to a duplicate member points at the canonical one', () => {
    const distance = model.compounds['occ/core'].members[0];
    const ref = distance.brief[0][3];
    expect(ref[0]).toBe('ref');
    expect(ref[1].to).toBe('occ/qm/Wavefunction');
    expect(ref[1].m).toBe(model.compounds['occ/qm/Wavefunction'].members[0].id);
  });

  test('types link to known compounds only', () => {
    const fromFchk = model.compounds['occ/qm/Wavefunction'].members[0];
    expect(fromFchk.type).toEqual([['ref', { to: 'occ/qm/Wavefunction' }, 'Wavefunction']]);
  });

  test('formulas, lists and code blocks survive', () => {
    const distance = model.compounds['occ/core'].members[0];
    expect(distance.details).toEqual([
      ['p', null, 'Uses ', ['math', null, '|a - b|'], '.'],
      ['ul', null, ['li', null, ['p', null, 'fast']]],
    ]);
    expect(element.details).toEqual([['p', null, 'Look elements up by symbol:'], ['pre', null, 'Element e("He");']]);
  });

  test('template parameters and bases', () => {
    const grid = model.compounds['occ/core/Grid'];
    expect(grid.templateParams.map((p) => [p.type.join(''), p.name, p.default])).toEqual([
      ['typename T', '', undefined],
      ['int', 'N', '3'],
    ]);
    expect(grid.bases).toEqual([['occ::core::GridBase'], ['std::vector< double >']]);
  });
});

describe('member ids', () => {
  test('overloads get distinct, stable anchors', () => {
    const ids = element.members.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(extractApi(join(import.meta.dir, 'fixtures/xml'), '0.10.0').compounds['occ/core/Element'].members.map((m) => m.id)).toEqual(ids);
  });
});
