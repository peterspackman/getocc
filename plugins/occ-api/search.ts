// Jump-to search over classes, namespaces and members. The index is built at build time and
// fetched by the browser the first time the search box gets focus.

import type { ApiModel } from './model';
import { pagePath } from './pages';

export interface SearchIndex {
  /** [path, qualified name, kind] */
  c: [string, string, string][];
  /** [compound index, anchor, name, kind, language]; overloads appear once. Bound names
   *  (Python, JS, Lua) that differ from the C++ name are extra entries with a language. */
  m: [number, string, string, string, string?][];
}

export interface Hit {
  path: string;
  /** Shown name: "Wavefunction" or "Wavefunction::load" */
  label: string;
  /** Where it lives: "occ::qm" */
  scope: string;
  kind: string;
  score: number;
}

export function buildSearchIndex(model: ApiModel, base = '/api'): SearchIndex {
  const ids = Object.keys(model.compounds).sort();
  const index: SearchIndex = { c: [], m: [] };
  ids.forEach((id, i) => {
    const c = model.compounds[id];
    index.c.push([pagePath(id, base), c.name, c.kind]);
    const seen = new Set<string>();
    for (const m of c.members) {
      if (seen.has(m.name) || m.kind === 'define' || m.name.startsWith('~')) continue;
      seen.add(m.name);
      index.m.push([i, m.id, m.name, m.kind]);
      for (const b of m.bindings ?? []) {
        const bound = b.name.split('.').pop()!;
        if (b.kind === 'ctor' || bound === m.name || seen.has(`${b.lang}:${bound}`)) continue;
        seen.add(`${b.lang}:${bound}`);
        index.m.push([i, m.id, bound, m.kind, b.lang]);
      }
    }
    for (const b of c.extras ?? []) {
      const bound = b.name.split('.').pop()!;
      if (b.kind === 'ctor' || seen.has(`${b.lang}:${bound}`)) continue;
      seen.add(`${b.lang}:${bound}`);
      index.m.push([i, EXTRAS_ANCHOR, bound, b.kind === 'function' ? 'function' : b.kind, b.lang]);
    }
  });
  return index;
}

/** Anchor of the page's "Only in the bindings" section */
export const EXTRAS_ANCHOR = 'bindings-only';

const LANG_NAME: Record<string, string> = { py: 'Python', js: 'JS', lua: 'Lua' };

/** Lower is better; -1 means no match. */
function score(name: string, q: string): number {
  const n = name.toLowerCase();
  if (n === q) return 0;
  if (n.startsWith(q)) return 1;
  const i = n.indexOf(q);
  if (i < 0) {
    // camelCase and snake_case spellings of one name: mullikenCharges ~ mulliken_charges
    const bare = n.replace(/_/g, '');
    const bq = q.replace(/_/g, '');
    return bare === bq ? 1 : bare.startsWith(bq) ? 2 : bare.includes(bq) ? 4 : -1;
  }
  // A match at a word start (after _ or ::) beats one in the middle of a word.
  return /[_:]/.test(n[i - 1]) ? 2 : 3;
}

const split = (qualified: string) => {
  const at = qualified.lastIndexOf('::');
  return at < 0 ? ['', qualified] : [qualified.slice(0, at), qualified.slice(at + 2)];
};

/**
 * Query is a name or part of one, optionally qualified: "load", "Wavefunction::load",
 * "qm::Wave". The part after the last "::" is matched against names; anything before it
 * must appear in the scope.
 */
export function search(index: SearchIndex, query: string, limit = 20): Hit[] {
  const q = query.trim().toLowerCase().replace(/\s+/g, '').replace(/\./g, '::');
  if (!q) return [];
  const [qScope, qName] = split(q);
  if (!qName) return [];
  const hits: Hit[] = [];
  const inScope = (scope: string) => !qScope || scope.toLowerCase().includes(qScope);

  for (const [path, name, kind] of index.c) {
    const [scope, short] = split(name);
    const s = score(short, qName);
    if (s >= 0 && inScope(scope)) hits.push({ path, label: short, scope, kind, score: s * 10 });
  }
  for (const [ci, anchor, name, kind, lang] of index.m) {
    const [path, owner, ownerKind] = index.c[ci];
    const s = score(name, qName);
    if (s < 0 || !inScope(owner)) continue;
    const label = ownerKind === 'namespace' ? name : `${split(owner)[1]}::${name}`;
    const scope = ownerKind === 'namespace' ? owner : split(owner)[0];
    hits.push({ path: `${path}#${anchor}`, label, scope, kind: lang ? `${LANG_NAME[lang] ?? lang} ${kind}` : kind, score: s * 10 + (lang ? 2 : 1) });
  }
  hits.sort((a, b) => a.score - b.score || a.label.length - b.label.length || a.label.localeCompare(b.label));
  // A bound name and its C++ member lead to the same place: keep the better-ranked one.
  const seenPaths = new Set<string>();
  const key = (h: Hit) => (h.path.endsWith(`#${EXTRAS_ANCHOR}`) ? `${h.path}:${h.label}` : h.path);
  return hits.filter((h) => !seenPaths.has(key(h)) && seenPaths.add(key(h))).slice(0, limit);
}
