// Python signatures and docstrings from occpy's nanobind stub (_occpy.pyi).

export interface PySig {
  /** Parameters as Python writes them, without self: "path: str, charge: int = 0" */
  params?: string;
  /** Return or property type */
  returns?: string;
}

export interface PyEntry {
  kind: 'method' | 'static' | 'property' | 'ctor' | 'function';
  sigs: PySig[];
  doc?: string;
}

/** class name ('' for module level) -> member name -> entry */
export type PyStubs = Map<string, Map<string, PyEntry>>;

/** Condense nanobind's array annotations and drop module prefixes. */
export function simplifyPyType(t: string): string {
  let s = t.replace(/\bnumpy\.typing\.|\bnumpy\.|\boccpy\._occpy\.|\b_occpy\.|\bcollections\.abc\.|\btyping\./g, '');
  // Annotated[NDArray[float64], dict(shape=(3, None), order='F')] -> ndarray[float64, (3, N)]
  s = s.replace(/Annotated\[NDArray\[(\w+)\],\s*dict\(([^)]*\)?)[^\]]*?\)\]/g, (_, dtype: string, inner: string) => {
    const shape = inner.match(/shape=\(([^)]*)\)/)?.[1];
    if (!shape) return `ndarray[${dtype}]`;
    const dims = shape
      .split(',')
      .map((d) => d.trim())
      .filter(Boolean)
      .map((d) => (d === 'None' ? 'N' : d));
    return `ndarray[${dtype}, (${dims.join(', ')}${dims.length === 1 ? ',' : ''})]`;
  });
  return s.replace(/\s+/g, ' ').trim();
}

/** Split on commas outside brackets. */
function splitParams(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth--;
    else if (c === "'" || c === '"') {
      const end = s.indexOf(c, i + 1);
      if (end > 0) i = end;
    } else if (c === ',' && depth === 0) {
      out.push(s.slice(start, i).trim());
      start = i + 1;
    }
  }
  const last = s.slice(start).trim();
  if (last) out.push(last);
  return out;
}

function cleanParams(raw: string, dropSelf: boolean): string {
  const parts = splitParams(raw).filter((p) => p !== '/' && p !== '*');
  if (dropSelf && parts[0] && /^(self|cls)\b/.test(parts[0])) parts.shift();
  return parts.map(simplifyPyType).join(', ');
}

export function parsePyi(text: string): PyStubs {
  const stubs: PyStubs = new Map([['', new Map()]]);
  const lines = text.split('\n');
  let cls = '';
  let classIndent = -1;
  let decorators: string[] = [];

  const entryFor = (owner: string, name: string, kind: PyEntry['kind']) => {
    const members = stubs.get(owner)!;
    let e = members.get(name);
    if (!e) {
      e = { kind, sigs: [] };
      members.set(name, e);
    }
    return e;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    const indent = line.length - line.trimStart().length;
    const t = line.trim();
    if (cls && indent <= classIndent) cls = '';

    const classMatch = t.match(/^class\s+(\w+)/);
    if (classMatch && indent === 0) {
      cls = classMatch[1];
      classIndent = indent;
      stubs.set(cls, new Map());
      decorators = [];
      continue;
    }
    if (t.startsWith('@')) {
      decorators.push(t);
      continue;
    }
    if (!t.startsWith('def ')) {
      decorators = [];
      continue;
    }

    // A def may span lines: read until the parentheses close and the header ends with ':'.
    let header = t;
    while (!/\)\s*(->[^:]*)?:\s*(\.\.\.)?\s*$/.test(header) && i + 1 < lines.length) header += ' ' + lines[++i].trim();
    const m = header.match(/^def\s+(\w+)\s*\(([\s\S]*)\)\s*(?:->\s*([\s\S]*?))?\s*:\s*(?:\.\.\.)?\s*$/);
    const decos = decorators;
    decorators = [];
    if (!m) continue;
    const [, name, rawParams, rawReturns] = m;

    // Docstring on the following lines
    let doc: string | undefined;
    const next = lines[i + 1]?.trim() ?? '';
    if (next.startsWith('"""')) {
      let body = next.slice(3);
      let j = i + 1;
      while (!body.includes('"""') && j + 1 < lines.length) body += '\n' + lines[++j].trim();
      doc = body.replace(/"""[\s\S]*$/, '').trim() || undefined;
      i = j;
    }

    const owner = indent > classIndent && cls ? cls : '';
    if (decos.some((d) => /\.setter$|\.deleter$/.test(d))) continue;
    if (name.startsWith('__') && name !== '__init__') continue;

    const isProperty = decos.includes('@property');
    const isStatic = decos.includes('@staticmethod') || decos.includes('@classmethod');
    const kind: PyEntry['kind'] = !owner ? 'function' : name === '__init__' ? 'ctor' : isProperty ? 'property' : isStatic ? 'static' : 'method';
    const e = entryFor(owner, name === '__init__' ? '__init__' : name, kind);
    const returns = rawReturns && rawReturns.trim() !== 'None' ? simplifyPyType(rawReturns) : undefined;
    e.sigs.push(kind === 'property' ? { returns } : { params: cleanParams(rawParams, !!owner && !isStatic), returns });
    if (doc && !e.doc) e.doc = doc;
  }
  return stubs;
}

/** Put Python signatures and docstrings on the model's Python bindings. Returns how many matched. */
export function attachPySigs(model: import('./model').ApiModel, stubs: PyStubs): { matched: number; missing: number } {
  let matched = 0;
  let missing = 0;
  const apply = (b: import('./model').Binding, owner: string) => {
    if (b.lang !== 'py') return;
    const name = b.kind === 'ctor' ? '__init__' : b.name.split('.').pop()!;
    const e = stubs.get(owner)?.get(name);
    if (!e) {
      missing++;
      return;
    }
    b.sigs = e.sigs;
    if (e.doc) b.doc = e.doc;
    matched++;
  };
  for (const c of Object.values(model.compounds)) {
    const owner = c.kind === 'namespace' ? '' : (c.bindings?.py?.split('.').pop() ?? '');
    if (c.kind !== 'namespace' && !c.bindings?.py) continue;
    for (const m of c.members) for (const b of m.bindings ?? []) apply(b, owner);
    for (const b of c.extras ?? []) apply(b, owner);
  }
  return { matched, missing };
}
