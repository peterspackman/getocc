// Run with: bun test plugins/occ-api
import { describe, expect, test } from 'bun:test';
import { join } from 'node:path';
import { extractApi } from '../extract';
import { bindingUsage, buildSidebar, groupBindings, languageSections, memberSections, pagePath, parseViewLang, plainText } from '../pages';

const model = extractApi(join(import.meta.dir, 'fixtures/xml'), '0.10.0');

describe('pagePath', () => {
  test('the occ namespace is the home page', () => {
    expect(pagePath('occ')).toBe('/api');
  });

  test('other pages drop the occ prefix', () => {
    expect(pagePath('occ/qm/Wavefunction')).toBe('/api/qm/Wavefunction');
  });
});

describe('memberSections', () => {
  const member = (name, extra = {}) => ({ id: name, kind: 'function', name, type: [], params: [], qualifiers: '', brief: [], details: [], line: 1, ...extra });
  const cls = (members) => ({ id: 'occ/X', kind: 'class', name: 'occ::X', brief: [], details: [], members });

  test('splits constructors, static functions, methods and data', () => {
    const sections = memberSections(
      cls([member('X'), member('from_file', { static: true }), member('size'), member('n', { kind: 'variable' }), member('~X')]),
    );
    expect(sections.map((s) => [s.title, s.groups.map((g) => g.name)])).toEqual([
      ['Constructors', ['X']],
      ['Static functions', ['from_file']],
      ['Methods', ['size']],
      ['Data members', ['n']],
    ]);
  });

  test('overloads share a group', () => {
    const [methods] = memberSections(cls([member('f'), member('g'), member('f', { id: 'f-2' })]));
    expect(methods.groups.map((g) => [g.name, g.overloads.map((m) => m.id)])).toEqual([
      ['f', ['f', 'f-2']],
      ['g', ['g']],
    ]);
  });

  test('namespace functions', () => {
    expect(memberSections(model.compounds['occ/core']).map((s) => s.title)).toEqual(['Functions']);
  });
});

describe('buildSidebar', () => {
  test('home link, then the namespace tree with classes as links', () => {
    const compounds = {
      occ: { id: 'occ', kind: 'namespace', name: 'occ', brief: [], details: [], members: [], children: ['occ/core'] },
      ...model.compounds,
    };
    const sidebar = buildSidebar(compounds);
    expect(sidebar[0]).toMatchObject({ type: 'link', label: 'occ', href: '/api' });
    expect(sidebar[1]).toMatchObject({ type: 'category', label: 'core', href: '/api/core' });
    expect(sidebar[1].items.map((i) => [i.type, i.label])).toEqual([
      ['link', 'Element'],
      ['link', 'Grid'],
    ]);
  });
});

describe('plainText', () => {
  test('flattens markup', () => {
    expect(plainText(model.compounds['occ/core/Element'].members[0].brief)).toBe('Construct an Element from its symbol or name.');
  });
});

describe('bindingUsage', () => {
  const cls = { py: 'occpy.Wavefunction', js: 'Module.Wavefunction', lua: 'occ.Wavefunction' };
  test.each([
    [{ lang: 'py', name: 'Wavefunction', kind: 'ctor' }, 'occpy.Wavefunction()'],
    [{ lang: 'js', name: 'Wavefunction', kind: 'ctor' }, 'new Module.Wavefunction()'],
    [{ lang: 'js', name: 'fromFchk', kind: 'static' }, 'Module.Wavefunction.fromFchk()'],
    [{ lang: 'py', name: 'mulliken_charges', kind: 'method' }, '.mulliken_charges()'],
    [{ lang: 'lua', name: 'mulliken_charges', kind: 'method' }, ':mulliken_charges()'],
    [{ lang: 'js', name: 'atoms', kind: 'property' }, '.atoms'],
    [{ lang: 'lua', name: 'occ.distance', kind: 'function' }, 'occ.distance()'],
  ])('%o -> %s', (b, expected) => {
    expect(bindingUsage(b, cls)).toBe(expected);
  });

  test('group bindings are merged across overloads, in language order', () => {
    const m = (bindings) => ({ bindings });
    expect(
      groupBindings([m([{ lang: 'lua', name: 'f', kind: 'method' }, { lang: 'py', name: 'f', kind: 'method' }]), m([{ lang: 'py', name: 'f', kind: 'method' }])]).map((b) => b.lang),
    ).toEqual(['py', 'lua']);
  });
});

describe('language views', () => {
  const member = (name, bindings, extra = {}) => ({ id: name, kind: 'function', name, type: [], params: [], qualifiers: '', brief: [], details: [], line: 1, bindings, ...extra });
  const cls = {
    id: 'occ/X', kind: 'class', name: 'occ::X', brief: [], details: [],
    bindings: { py: 'occpy.X' },
    members: [
      member('X', [{ lang: 'py', name: 'X', kind: 'ctor' }]),
      member('size', [{ lang: 'py', name: 'size', kind: 'method' }, { lang: 'lua', name: 'size', kind: 'property' }]),
      member('internal', undefined),
      member('n', [{ lang: 'py', name: 'count', kind: 'property' }], { kind: 'variable' }),
    ],
    extras: [{ lang: 'py', name: 'copy', kind: 'method' }],
  };

  test('only bound names, grouped by use, anchored at the C++ member', () => {
    expect(languageSections(cls, 'py').map((s) => [s.title, s.entries.map((e) => [e.id, e.binding.name, e.members.length])])).toEqual([
      ['Constructors', [['X', 'X', 1]]],
      ['Properties', [['n', 'count', 1]]],
      ['Methods', [['size', 'size', 1], ['py-copy', 'copy', 0]]],
    ]);
  });

  test('a language that binds nothing gets no sections', () => {
    expect(languageSections(cls, 'js')).toEqual([]);
  });

  test('the sidebar for a language keeps only bound classes, under their bound names', () => {
    const compounds = {
      occ: { id: 'occ', kind: 'namespace', name: 'occ', brief: [], details: [], members: [], children: ['occ/core'] },
      ...model.compounds,
    };
    compounds['occ/core/Element'] = { ...compounds['occ/core/Element'], bindings: { lua: 'occ.Elem' } };
    const lua = buildSidebar(compounds, '/api', 'lua');
    expect(lua[1].items.map((i) => i.label)).toEqual(['Elem']);
    expect(buildSidebar(compounds, '/api', 'js')).toHaveLength(1);
  });

  test('?lang= accepts names and codes', () => {
    expect(['python', 'py', 'Lua', 'cpp', 'fortran'].map(parseViewLang)).toEqual(['py', 'py', 'lua', 'cpp', undefined]);
  });
});
