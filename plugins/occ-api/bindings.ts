// Python (nanobind), JavaScript (embind) and Lua (LuaBridge) names for the C++ API, read from
// occ's binding sources.
//
// Each binding file registers classes as a chain of calls:
//   nb::class_<Wavefunction>(m, "Wavefunction").def("mulliken_charges", &Wavefunction::mulliken_charges)
//   class_<Wavefunction>("Wavefunction").function("mullikenCharges", &Wavefunction::mulliken_charges)
//   .beginClass<Wavefunction>("Wavefunction").addFunction("mulliken_charges", ...)
// We read those chains (no C++ parser: just statements, calls and balanced brackets) and map
// each bound name to the C++ member it names. A lambda maps to a member when its name matches
// one it calls; otherwise it is an "extra", a convenience that exists only in that language.

import type { ApiModel, Binding, BindingKind, Compound, Lang } from './model';

export interface ScannedClass {
  lang: Lang;
  /** C++ type as written in the binding: "Wavefunction" or "occ::qm::Wavefunction" */
  type: string;
  /** Name in the language, qualified: "occpy.Wavefunction" */
  name: string;
}

export interface ScannedMember {
  lang: Lang;
  /** C++ type of the owning class as written, or null for a free function */
  owner: string | null;
  /** Bound name; free functions are qualified ("occpy.distance") */
  name: string;
  kind: BindingKind;
  /** C++ entity from a pointer such as &Wavefunction::load, as written */
  target?: string;
  /** Member names the lambda calls or reads, for lambdas */
  uses?: string[];
}

export interface Scan {
  lang: Lang;
  /** Namespaces the file implies, from its name and using-directives: ["qm", "core"] */
  hints: string[];
  classes: ScannedClass[];
  members: ScannedMember[];
}

// --- Reading C++ ----------------------------------------------------------------------------

function stripComments(src: string): string {
  let out = '';
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '"' || c === "'") {
      const end = skipString(src, i);
      out += src.slice(i, end);
      i = end - 1;
    } else if (c === '/' && src[i + 1] === '/') {
      while (i < src.length && src[i] !== '\n') i++;
      out += '\n';
    } else if (c === '/' && src[i + 1] === '*') {
      i = src.indexOf('*/', i + 2);
      if (i < 0) break;
      i++;
    } else out += c;
  }
  return out;
}

/** Index just past a string or char literal starting at i (raw strings included). */
function skipString(s: string, i: number): number {
  const q = s[i];
  if (q === '"' && s[i - 1] === 'R') {
    const open = s.indexOf('(', i);
    const delim = `)${s.slice(i + 1, open)}"`;
    return s.indexOf(delim, open) + delim.length;
  }
  if (q === "'" && /[0-9A-Fa-f]/.test(s[i - 1] ?? '')) return i + 1; // digit separator
  for (let j = i + 1; j < s.length; j++) {
    if (s[j] === '\\') j++;
    else if (s[j] === q) return j + 1;
  }
  return s.length;
}

const OPEN: Record<string, string> = { '(': ')', '[': ']', '{': '}' };

/** Index just past the bracket matching the one at i. Angle brackets are tracked only after an identifier. */
function skipBalanced(s: string, i: number): number {
  const stack: string[] = [];
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (c === '"' || c === "'") {
      j = skipString(s, j) - 1;
    } else if (c in OPEN) stack.push(OPEN[c]);
    else if (c === '<' && stack.length === 0 && j === i) stack.push('>');
    else if (c === '<' && stack[stack.length - 1] === '>' && /[\w\s:]/.test(s[j - 1])) stack.push('>');
    else if (c === stack[stack.length - 1] && !(c === '>' && s[j - 1] === '-')) {
      stack.pop();
      if (stack.length === 0) return j + 1;
    }
  }
  return s.length;
}

/** Top-level statements: split on ';' outside brackets. */
function statements(src: string): string[] {
  const out: string[] = [];
  let start = 0;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '"' || c === "'") i = skipString(src, i) - 1;
    else if (c === '(' || c === '[') i = skipBalanced(src, i) - 1;
    else if (c === ';' || c === '{' || c === '}') {
      out.push(src.slice(start, i));
      start = i + 1;
    }
  }
  out.push(src.slice(start));
  return out.map((s) => s.trim()).filter(Boolean);
}

interface Call {
  name: string;
  targs: string[];
  args: string[];
  /** For `nb::class_<T> var(m, "Name")`: the variable declared */
  var?: string;
}

/** Split on commas outside brackets (angle brackets after identifiers count). */
function splitTop(s: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let angle = 0;
  let start = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '"' || c === "'") i = skipString(s, i) - 1;
    else if (c in OPEN) depth++;
    else if (c === ')' || c === ']' || c === '}') depth--;
    else if (c === '<' && depth === 0 && /[\w:]/.test(s[i - 1] ?? '')) angle++;
    else if (c === '>' && depth === 0 && angle > 0 && s[i - 1] !== '-') angle--;
    else if (c === ',' && depth === 0 && angle === 0) {
      parts.push(s.slice(start, i).trim());
      start = i + 1;
    }
  }
  const last = s.slice(start).trim();
  if (last || parts.length) parts.push(last);
  return parts;
}

/** The chain of calls in a statement: name<targs>(args) at the top level. */
function calls(stmt: string): Call[] {
  const out: Call[] = [];
  const ident = /[A-Za-z_][\w]*(?:\s*::\s*[A-Za-z_]\w*)*/y;
  for (let i = 0; i < stmt.length; ) {
    const c = stmt[i];
    if (c === '"' || c === "'") {
      i = skipString(stmt, i);
      continue;
    }
    if (c === '(' || c === '[' || c === '{') {
      i = skipBalanced(stmt, i);
      continue;
    }
    ident.lastIndex = i;
    const m = /[A-Za-z_]/.test(c) && !/[\w]/.test(stmt[i - 1] ?? '') ? ident.exec(stmt) : null;
    if (!m) {
      i++;
      continue;
    }
    let j = i + m[0].length;
    while (/\s/.test(stmt[j])) j++;
    let targs: string[] = [];
    if (stmt[j] === '<') {
      const end = skipBalanced(stmt, j);
      targs = splitTop(stmt.slice(j + 1, end - 1));
      j = end;
      while (/\s/.test(stmt[j])) j++;
      // A declaration: Type<T> var(args)
      const decl = /([A-Za-z_]\w*)\s*\(/y;
      decl.lastIndex = j;
      const d = decl.exec(stmt);
      if (d) {
        const open = j + d[0].length - 1;
        const end2 = skipBalanced(stmt, open);
        out.push({ name: m[0].replace(/\s+/g, ''), targs, args: splitTop(stmt.slice(open + 1, end2 - 1)), var: d[1] });
        i = end2;
        continue;
      }
    }
    if (stmt[j] === '(') {
      const end = skipBalanced(stmt, j);
      out.push({ name: m[0].replace(/\s+/g, ''), targs, args: splitTop(stmt.slice(j + 1, end - 1)) });
      i = end;
    } else i = j;
  }
  return out;
}

const stringArg = (a: string | undefined) => a?.match(/^"((?:[^"\\]|\\.)*)"$/)?.[1];
const isLambda = (a: string) => /\[[^\]]*\]\s*(?:\(|\{|mutable)/.test(a);
/** &Class::member, bare or inside an overload cast; never from inside a lambda. */
const pointerTarget = (args: string[]) => {
  for (const a of args) {
    if (isLambda(a)) continue;
    const m = a.match(/&\s*([A-Za-z_][\w:]*)/);
    if (m) return m[1];
  }
  return undefined;
};
/** Members a lambda body calls or reads: Type::name(, ->name, .name */
const lambdaUses = (args: string[]) => {
  const body = args.find(isLambda);
  if (!body) return undefined;
  const uses = new Set<string>();
  for (const m of body.matchAll(/(?:->|\.|::)\s*([A-Za-z_]\w*)/g)) uses.add(m[1]);
  for (const m of body.matchAll(/(?<![\w.>:])([A-Za-z_]\w*)\s*\(/g)) uses.add(m[1]);
  return [...uses];
};

// --- Per-language rules --------------------------------------------------------------------

const PY_MEMBER: Record<string, BindingKind> = {
  def: 'method',
  def_static: 'static',
  def_rw: 'property',
  def_ro: 'property',
  def_prop_ro: 'property',
  def_prop_rw: 'property',
  def_rw_static: 'static',
  def_ro_static: 'static',
};
const JS_MEMBER: Record<string, BindingKind> = { function: 'method', class_function: 'static', property: 'property' };
const LUA_MEMBER: Record<string, BindingKind> = {
  addFunction: 'method',
  addStaticFunction: 'static',
  addProperty: 'property',
  addStaticProperty: 'static',
  addVariable: 'property',
};
const SKIPPED = /^(?:nb::)?(?:enum_|value_object|value_array|register_vector|register_map|register_optional|exception|bind_vector|bind_map)$/;
const PREFIX: Record<Lang, string> = { py: 'occpy.', js: 'Module.', lua: '' };

export function scanBindings(source: string, lang: Lang, fileName: string): Scan {
  const src = stripComments(source);
  const hints = [fileName.replace(/^.*\//, '').replace(/_bindings\.cpp$|\.cpp$/, '')];
  for (const m of src.matchAll(/using\s+namespace\s+occ::([\w:]+)/g)) hints.push(m[1].replace(/::/g, '/'));
  const scan: Scan = { lang, hints, classes: [], members: [] };
  const namespaces: string[] = [];
  const stmts = statements(src);

  // File-local names for C++ types: `using HF = SCF<HartreeFock>`, `using occ::gto::Shell`
  const aliases = new Map<string, string>();
  for (const st of stmts) {
    const a = st.match(/^using\s+(\w+)\s*=\s*(?:typename\s+)?([\s\S]+)$/);
    if (a) aliases.set(a[1], a[2].trim());
    const d = st.match(/^using\s+((?:\w+::)+(\w+))$/);
    if (d) aliases.set(d[2], d[1]);
  }
  const expand = (t: string) => aliases.get(t.trim()) ?? t.trim();
  const vars = new Map<string, string>();

  for (const stmt of stmts) {
    const head = stmt.match(/^(\w+)\s*\./);
    let owner: string | null = head ? (vars.get(head[1]) ?? null) : null;
    const assigned = stmt.match(/^auto\s+(\w+)\s*=/)?.[1];
    let skipping = false;
    for (const call of calls(stmt)) {
      const name = call.name;
      const label = stringArg(call.args[0]);

      // Class registrations
      if (lang !== 'lua' && /^(?:nb::)?class_$/.test(name) && call.targs.length) {
        const n = stringArg(lang === 'py' ? call.args[1] : call.args[0]);
        if (!n) continue;
        owner = expand(call.targs[0]);
        skipping = false;
        const v = call.var ?? assigned;
        if (v) vars.set(v, owner);
        scan.classes.push({ lang, type: owner, name: PREFIX[lang] + n });
        continue;
      }
      if (lang === 'lua' && (name === 'beginClass' || name === 'deriveClass') && label && call.targs.length) {
        owner = expand(call.targs[0]);
        scan.classes.push({ lang, type: owner, name: [...namespaces, label].join('.') });
        continue;
      }
      if (SKIPPED.test(name)) {
        owner = null;
        skipping = true;
        continue;
      }
      if (lang === 'lua') {
        if (name === 'beginNamespace' && label) namespaces.push(label);
        else if (name === 'endNamespace') namespaces.pop();
        else if (name === 'endClass') owner = null;
      }
      if (skipping) continue;

      // Constructors
      const isCtor =
        (lang === 'py' && name === 'def' && /^nb::init\s*</.test(call.args[0] ?? '')) ||
        (lang === 'js' && name === 'constructor') ||
        (lang === 'lua' && /^addConstructor/.test(name));
      if (isCtor) {
        if (owner) scan.members.push({ lang, owner, name: shortType(owner), kind: 'ctor' });
        continue;
      }

      // Members and free functions
      const kind = (lang === 'py' ? PY_MEMBER : lang === 'js' ? JS_MEMBER : LUA_MEMBER)[name];
      const isFree = !owner && ((lang === 'py' && name === 'def') || (lang === 'js' && /^(?:emscripten::)?function$/.test(name)) || (lang === 'lua' && name === 'addFunction'));
      // Python dunders and Lua metamethods (__len, __tostring) are protocol, not API.
      if (!label || label.startsWith('__')) continue;
      if (owner && kind) {
        const m: ScannedMember = { lang, owner, name: label, kind };
        const target = pointerTarget(call.args.slice(1));
        if (target) m.target = target;
        else m.uses = lambdaUses(call.args.slice(1));
        scan.members.push(m);
      } else if (isFree) {
        const qualified = lang === 'lua' ? [...namespaces, label].join('.') : PREFIX[lang] + label;
        const m: ScannedMember = { lang, owner: null, name: qualified, kind: 'function' };
        const target = pointerTarget(call.args.slice(1));
        if (target) m.target = target;
        else m.uses = lambdaUses(call.args.slice(1));
        scan.members.push(m);
      }
    }
  }
  return scan;
}

/** Drop template arguments: occ::core::Grid<double, 3> -> occ::core::Grid (nested ones too). */
function stripTemplate(t: string): string {
  let out = '';
  let depth = 0;
  for (const c of t) {
    if (c === '<') depth++;
    else if (c === '>') depth--;
    else if (depth === 0) out += c;
  }
  return out;
}
const shortType = (t: string) => stripTemplate(t).split('::').pop()!.trim();

// --- Attaching to the model ----------------------------------------------------------------

export interface AttachReport {
  classes: number;
  members: number;
  extras: number;
  unresolvedClasses: string[];
  unresolvedFunctions: string[];
}

const norm = (s: string) => s.replace(/_/g, '').toLowerCase();

export function attachBindings(model: ApiModel, scans: Scan[]): AttachReport {
  const report: AttachReport = { classes: 0, members: 0, extras: 0, unresolvedClasses: [], unresolvedFunctions: [] };
  const all = Object.values(model.compounds);
  const byQualified = new Map<string, Compound>();
  const byShort = new Map<string, Compound[]>();
  for (const c of all) {
    if (c.kind === 'namespace') continue;
    for (const n of [c.name, ...(c.aliases ?? [])]) byQualified.set(n, c);
    const s = shortType(c.name);
    byShort.set(s, [...(byShort.get(s) ?? []), c]);
  }

  const resolveClass = (type: string, hints: string[]): Compound | undefined => {
    const t = stripTemplate(type).replace(/\s+/g, '').replace(/^::/, '');
    if (t.includes('::')) {
      const exact = byQualified.get(t) ?? byQualified.get(`occ::${t}`);
      if (exact) return exact;
      const suffix = [...byQualified.entries()].filter(([n]) => n.endsWith(`::${t}`)).map(([, c]) => c);
      const unique = [...new Set(suffix)];
      return unique.length === 1 ? unique[0] : undefined;
    }
    const candidates = byShort.get(t) ?? [];
    if (candidates.length <= 1) return candidates[0];
    // Prefer the class that is in (or imported into) a namespace the file works in.
    for (const h of hints) {
      const ns = `occ::${h.replace(/\//g, '::')}::`;
      const hit = candidates.filter((c) => [c.name, ...(c.aliases ?? [])].some((n) => n.startsWith(ns) && !n.slice(ns.length).includes('::')));
      if (hit.length === 1) return hit[0];
    }
    return undefined;
  };

  const add = (list: Binding[] | undefined, b: Binding): Binding[] => {
    const out = list ?? [];
    if (!out.some((x) => x.lang === b.lang && x.name === b.name && x.kind === b.kind)) out.push(b);
    return out;
  };

  // Free functions: qualified name -> namespace member
  const functionsByName = new Map<string, { c: Compound; name: string }[]>();
  for (const c of all) {
    if (c.kind !== 'namespace') continue;
    for (const m of c.members) {
      if (m.kind !== 'function') continue;
      const list = functionsByName.get(m.name) ?? [];
      if (!list.some((x) => x.c === c)) list.push({ c, name: m.name });
      functionsByName.set(m.name, list);
    }
  }

  for (const scan of scans) {
    const classOf = new Map<string, Compound | undefined>();
    for (const cls of scan.classes) {
      const c = resolveClass(cls.type, scan.hints);
      classOf.set(cls.type, c);
      if (!c) {
        report.unresolvedClasses.push(`${scan.lang}:${cls.type}`);
        continue;
      }
      c.bindings = { ...c.bindings, [scan.lang]: c.bindings?.[scan.lang] ?? cls.name };
      report.classes++;
    }

    for (const m of scan.members) {
      const b: Binding = { lang: scan.lang, name: m.name, kind: m.kind };
      if (m.owner === null) {
        const fname = (m.target ?? '').split('::').pop() || undefined;
        const nsPath = m.target?.includes('::') ? m.target.split('::').slice(0, -1).join('/') : undefined;
        const short = m.name.split('.').pop()!;
        let candidates = functionsByName.get(fname ?? short) ?? (m.uses ?? []).flatMap((u) => (norm(u) === norm(short) ? (functionsByName.get(u) ?? []) : []));
        if (nsPath) candidates = candidates.filter((x) => x.c.id === nsPath || x.c.id.endsWith(`/${nsPath}`));
        if (candidates.length > 1) {
          const hinted = candidates.filter((x) => scan.hints.some((h) => x.c.id === `occ/${h}`));
          if (hinted.length === 1) candidates = hinted;
        }
        if (candidates.length === 1) {
          const target = candidates[0].c.members.find((x) => x.name === candidates[0].name)!;
          target.bindings = add(target.bindings, b);
          report.members++;
        } else {
          // Exists only in the bindings: listed with the root namespace.
          const root = model.compounds.occ;
          if (root) root.extras = add(root.extras, b);
          report.unresolvedFunctions.push(`${scan.lang}:${m.name}`);
        }
        continue;
      }

      const c = classOf.get(m.owner) ?? resolveClass(m.owner, scan.hints);
      if (!c) continue;
      const self = shortType(c.name);
      let memberName: string | undefined;
      if (m.kind === 'ctor') memberName = self;
      else if (m.target) memberName = m.target.split('::').pop();
      else {
        // A lambda: a member of the same name that it calls, or failing that any same-named member.
        const named = c.members.find((x) => norm(x.name) === norm(m.name));
        if (named && (m.uses ?? []).some((u) => norm(u) === norm(m.name))) memberName = named.name;
      }
      const target = memberName ? c.members.find((x) => x.name === memberName) : undefined;
      if (target) {
        target.bindings = add(target.bindings, b);
        report.members++;
      } else {
        c.extras = add(c.extras, b);
        report.extras++;
      }
    }
  }
  return report;
}
