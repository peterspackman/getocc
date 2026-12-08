// Run with: bun test plugins/occ-api
import { describe, expect, test } from 'bun:test';
import { join } from 'node:path';
import { attachBindings, scanBindings } from '../bindings';
import { extractApi } from '../extract';

const fresh = () => extractApi(join(import.meta.dir, 'fixtures/xml'), '0.10.0');

const python = `
#include <nanobind/nanobind.h>
nb::module_ register_qm_bindings(nb::module_ &m) {
  using namespace occ::qm;
  // nb::class_<Ignored>(m, "Ignored")
  nb::class_<Wavefunction>(m, "Wavefunction")
      .def_static("from_fchk", [](const std::string &f) { return Wavefunction::from_fchk(f); })
      .def_prop_ro("total_energy", [](const Wavefunction &wfn) { return wfn.energy.total; })
      .def("__repr__", [](const Wavefunction &w) { return "<Wavefunction (x)>"; });
  nb::class_<occ::core::Element>(m, "Element")
      .def(nb::init<const std::string &, bool>(), "symbol"_a, "exact"_a = false)
      .def("mass", &Element::mass, "Atomic mass");
  nb::enum_<Origin>(m, "Origin").value("Cartesian", Origin::Cartesian);
  m.def("distance", &occ::core::distance, "a"_a, "b"_a);
  return m;
}`;

const js = `
EMSCRIPTEN_BINDINGS(qm) {
  class_<Wavefunction>("Wavefunction")
      .class_function("fromFchk", &Wavefunction::from_fchk);
  class_<Element>("Element")
      .constructor<const std::string &, bool>()
      .property("mass", &Element::mass);
  function("distance", &distance);
}`;

const lua = `
void register_qm(lua_State *L) {
  lb::getGlobalNamespace(L)
      .beginNamespace("occ")
      .beginClass<Wavefunction>("Wavefunction")
      .addStaticFunction("from_fchk", &Wavefunction::from_fchk)
      .endClass()
      .beginClass<Element>("Element")
      .addConstructor<void (*)(const std::string &, bool)>()
      .addProperty("mass", +[](const Element *e) { return e->mass(); })
      .endClass()
      .addFunction("distance", &occ::core::distance)
      .endNamespace();
}`;

describe('scanBindings', () => {
  test('python classes and members, comments ignored', () => {
    const scan = scanBindings(python, 'py', 'qm_bindings.cpp');
    expect(scan.classes.map((c) => [c.type, c.name])).toEqual([
      ['Wavefunction', 'occpy.Wavefunction'],
      ['occ::core::Element', 'occpy.Element'],
    ]);
    expect(scan.members.map((m) => [m.owner, m.name, m.kind, m.target ?? null])).toEqual([
      ['Wavefunction', 'from_fchk', 'static', null],
      ['Wavefunction', 'total_energy', 'property', null],
      ['occ::core::Element', 'Element', 'ctor', null],
      ['occ::core::Element', 'mass', 'method', 'Element::mass'],
      [null, 'occpy.distance', 'function', 'occ::core::distance'],
    ]);
  });

  test('js', () => {
    const scan = scanBindings(js, 'js', 'qm_bindings.cpp');
    expect(scan.classes.map((c) => c.name)).toEqual(['Module.Wavefunction', 'Module.Element']);
    expect(scan.members.map((m) => [m.owner, m.name, m.kind])).toEqual([
      ['Wavefunction', 'fromFchk', 'static'],
      ['Element', 'Element', 'ctor'],
      ['Element', 'mass', 'property'],
      [null, 'Module.distance', 'function'],
    ]);
  });

  test('lua namespaces qualify names', () => {
    const scan = scanBindings(lua, 'lua', 'qm_bindings.cpp');
    expect(scan.classes.map((c) => c.name)).toEqual(['occ.Wavefunction', 'occ.Element']);
    expect(scan.members.map((m) => [m.owner, m.name, m.kind])).toEqual([
      ['Wavefunction', 'from_fchk', 'static'],
      ['Element', 'Element', 'ctor'],
      ['Element', 'mass', 'property'],
      [null, 'occ.distance', 'function'],
    ]);
  });
});

describe('harder shapes', () => {
  const tricky = `
nb::module_ register_qm_bindings(nb::module_ &m) {
  using HF = SCF<Wavefunction>;
  using occ::core::Element;
  auto wfn = nb::class_<HF>(m, "HF");
  wfn.def_static("from_fchk", &Wavefunction::from_fchk);
  nb::class_<core::Element> el(m, "Element");
  el.def("mass", &Element::mass);
  nb::class_<occ::core::Grid<double, 3>>(m, "Grid3");
  m.def("dist", [](const Vec3 &a, const Vec3 &b) { return distance(a, b); });
  m.def("set_level", nb::overload_cast<int>(&occ::core::distance));
}`;
  const scan = scanBindings(tricky, 'py', 'qm_bindings.cpp');

  test('chains continued through a variable, aliases expanded', () => {
    expect(scan.members.slice(0, 2).map((m) => [m.owner, m.name])).toEqual([
      ['SCF<Wavefunction>', 'from_fchk'],
      ['core::Element', 'mass'],
    ]);
  });

  test('resolves partial qualification, templates and overloaded free functions', () => {
    const model = fresh();
    const report = attachBindings(model, [scan]);
    expect(model.compounds['occ/core/Element'].bindings).toEqual({ py: 'occpy.Element' });
    expect(model.compounds['occ/core/Grid'].bindings).toEqual({ py: 'occpy.Grid3' });
    expect(model.compounds['occ/core'].members[0].bindings.map((b) => b.name)).toEqual(['occpy.set_level']);
    expect(report.unresolvedFunctions).toEqual(['py:occpy.dist']);
    expect(model.compounds['occ/core'].extras).toBeUndefined();
  });

  test('a lambda calling a same-named free function maps to it', () => {
    const lambda = scanBindings('void f() { function("distance", optional_override([](Vec3 a, Vec3 b) { return distance(a, b); })); }', 'js', 'core_bindings.cpp');
    const model = fresh();
    attachBindings(model, [lambda]);
    expect(model.compounds['occ/core'].members[0].bindings).toEqual([{ lang: 'js', name: 'Module.distance', kind: 'function' }]);
  });
});

test('an & inside a lambda is not a member pointer', () => {
  const scan = scanBindings(
    'void f() { lb::getGlobalNamespace(L).beginNamespace("occ").beginClass<Element>("Element").addFunction("esp", +[](const Element &e, const Vec &q) { return q; }).addFunction("__len", &Element::mass).endClass().endNamespace(); }',
    'lua',
    'core_bindings.cpp',
  );
  expect(scan.members.map((m) => [m.name, m.target ?? null])).toEqual([['esp', null]]);
});

describe('attachBindings', () => {
  const model = fresh();
  const report = attachBindings(model, [
    scanBindings(python, 'py', 'qm_bindings.cpp'),
    scanBindings(js, 'js', 'qm_bindings.cpp'),
    scanBindings(lua, 'lua', 'qm_bindings.cpp'),
  ]);
  const wfn = model.compounds['occ/qm/Wavefunction'];
  const element = model.compounds['occ/core/Element'];

  test('class names per language', () => {
    expect(wfn.bindings).toEqual({ py: 'occpy.Wavefunction', js: 'Module.Wavefunction', lua: 'occ.Wavefunction' });
  });

  test('a lambda that calls a member of the same name maps to it', () => {
    expect(wfn.members[0].bindings).toEqual([
      { lang: 'py', name: 'from_fchk', kind: 'static' },
      { lang: 'js', name: 'fromFchk', kind: 'static' },
      { lang: 'lua', name: 'from_fchk', kind: 'static' },
    ]);
    expect(element.members[1].bindings.map((b) => b.lang)).toEqual(['py', 'js', 'lua']);
  });

  test('constructors attach to the constructor', () => {
    expect(element.members[0].bindings.map((b) => [b.lang, b.kind])).toEqual([
      ['py', 'ctor'],
      ['js', 'ctor'],
      ['lua', 'ctor'],
    ]);
  });

  test('bindings with no C++ member become extras; dunders are skipped', () => {
    expect(wfn.extras).toEqual([{ lang: 'py', name: 'total_energy', kind: 'property' }]);
  });

  test('free functions attach to the namespace member', () => {
    const distance = model.compounds['occ/core'].members[0];
    expect(distance.bindings).toEqual([
      { lang: 'py', name: 'occpy.distance', kind: 'function' },
      { lang: 'js', name: 'Module.distance', kind: 'function' },
      { lang: 'lua', name: 'occ.distance', kind: 'function' },
    ]);
  });

  test('report counts what could not be resolved', () => {
    expect(report.unresolvedClasses).toEqual([]);
    expect(report.extras).toBe(1);
  });
});
