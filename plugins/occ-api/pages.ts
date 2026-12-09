// Pure helpers shared by the plugin (Node) and the page template (browser).

import type { Binding, BindingKind, Compound, Doc, Lang, Member } from './model';

/** URL of a compound page: the occ namespace is the reference's home page. */
export function pagePath(id: string, base = '/api'): string {
  return id === 'occ' ? base : `${base}/${id.replace(/^occ\//, '')}`;
}

export function shortName(name: string): string {
  return name.split('::').pop()!;
}

export interface MemberGroup {
  /** Anchor of the first overload, used for the heading */
  id: string;
  name: string;
  overloads: Member[];
}

export interface Section {
  id: string;
  title: string;
  groups: MemberGroup[];
}

function groupByName(members: Member[]): MemberGroup[] {
  const groups = new Map<string, MemberGroup>();
  for (const m of members) {
    const g = groups.get(m.name);
    if (g) g.overloads.push(m);
    else groups.set(m.name, { id: m.id, name: m.name, overloads: [m] });
  }
  return [...groups.values()];
}

/** Members in the order a reader looks for them; empty sections are left out. */
export function memberSections(c: Compound): Section[] {
  const self = shortName(c.name);
  const isCtor = (m: Member) => m.kind === 'function' && m.name === self;
  const isType = (m: Member) => m.kind === 'typedef' || m.kind === 'enum' || m.kind === 'other';
  const isOperator = (m: Member) => m.kind === 'function' && m.name.startsWith('operator');
  const kept = c.members.filter((m) => m.kind !== 'define' && m.name !== `~${self}`);
  const used = new Set<Member>();
  const take = (pred: (m: Member) => boolean) =>
    kept.filter((m) => !used.has(m) && pred(m)).map((m) => (used.add(m), m));

  const plan: [string, string, (m: Member) => boolean][] =
    c.kind === 'namespace'
      ? [
          ['types', 'Types', isType],
          ['functions', 'Functions', (m) => m.kind === 'function' && !isOperator(m)],
          ['operators', 'Operators', isOperator],
          ['variables', 'Variables', (m) => m.kind === 'variable'],
        ]
      : [
          ['types', 'Types', isType],
          ['constructors', 'Constructors', isCtor],
          ['static', 'Static functions', (m) => m.kind === 'function' && !!m.static && !isOperator(m)],
          ['methods', 'Methods', (m) => m.kind === 'function' && !isOperator(m)],
          ['operators', 'Operators', isOperator],
          ['data', 'Data members', (m) => m.kind === 'variable'],
        ];
  return plan
    .map(([id, title, pred]) => ({ id, title, groups: groupByName(take(pred)) }))
    .filter((s) => s.groups.length > 0);
}

// --- Sidebar ------------------------------------------------------------------------------

export type SidebarItem =
  | { type: 'link'; label: string; href: string; className?: string }
  | {
      type: 'category';
      label: string;
      href: string;
      items: SidebarItem[];
      collapsed: boolean;
      collapsible: boolean;
      className?: string;
    };

/**
 * Namespace tree: a category per namespace (linking to its page), a link per class. For a
 * language, only what it binds, with classes under their bound names.
 */
export function buildSidebar(compounds: Record<string, Compound>, base = '/api', lang?: Lang): SidebarItem[] {
  const label = (c: Compound) => (lang && c.bindings?.[lang] ? c.bindings[lang]!.split('.').pop()! : shortName(c.name));
  const item = (id: string): SidebarItem | null => {
    const c = compounds[id];
    if (c.kind !== 'namespace') return !lang || isBound(c, lang) ? { type: 'link', label: label(c), href: pagePath(id, base) } : null;
    const kids = (c.children ?? []).filter((k) => compounds[k]);
    const byName = (a: string, b: string) => label(compounds[a]).localeCompare(label(compounds[b]), 'en', { sensitivity: 'base' });
    const namespaces = kids.filter((k) => compounds[k].kind === 'namespace').sort(byName);
    const classes = kids.filter((k) => compounds[k].kind !== 'namespace').sort(byName);
    const items = [...namespaces, ...classes].map(item).filter((i): i is SidebarItem => i !== null);
    if (lang && items.length === 0 && !isBound(c, lang)) return null;
    return {
      type: 'category',
      label: label(c),
      href: pagePath(id, base),
      items,
      collapsed: true,
      collapsible: true,
      className: 'api-sidebar-namespace',
    };
  };
  if (!compounds.occ) return [];
  const top = item('occ') as Extract<SidebarItem, { type: 'category' }> | null;
  return [{ type: 'link', label: 'occ', href: pagePath('occ', base), className: 'api-sidebar-home' }, ...(top?.items ?? [])];
}


// --- Plain text, for summaries and search -------------------------------------------------

export function plainText(docs: Doc[] | undefined): string {
  if (!docs) return '';
  return docs
    .map((d) => (typeof d === 'string' ? d : d[0] === 'html' ? '' : plainText(d.slice(2) as Doc[])))
    .join(d0(docs))
    .replace(/\s+/g, ' ')
    .trim();
}

// Paragraph-level elements are joined with a space; inline content is not.
const d0 = (docs: Doc[]) => (docs.some((d) => typeof d !== 'string' && (d[0] === 'p' || d[0] === 'li')) ? ' ' : '');

// --- Bindings ------------------------------------------------------------------------------

export const LANG_LABEL: Record<Lang, string> = { py: 'Python', js: 'JavaScript', lua: 'Lua' };
export const LANGS: Lang[] = ['py', 'js', 'lua'];

/** How a bound name is used: "wfn.mulliken_charges()" style, without the object. */
export function bindingUsage(b: Binding, cls?: Partial<Record<Lang, string>>): string {
  const owner = cls?.[b.lang] ?? '';
  switch (b.kind) {
    case 'ctor':
      return `${b.lang === 'js' ? 'new ' : ''}${owner || b.name}()`;
    case 'static':
      return `${owner ? `${owner}.` : ''}${b.name}()`;
    case 'method':
      return `${b.lang === 'lua' ? ':' : '.'}${b.name}()`;
    case 'property':
      return `.${b.name}`;
    case 'function':
      return `${b.name}()`;
  }
}

/** Bindings of every overload in a group, in language order, without repeats. */
export function groupBindings(members: Member[]): Binding[] {
  const seen = new Set<string>();
  const out: Binding[] = [];
  for (const b of members.flatMap((m) => m.bindings ?? [])) {
    const key = `${b.lang}:${b.kind}:${b.name}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(b);
    }
  }
  return out.sort((a, b) => LANGS.indexOf(a.lang) - LANGS.indexOf(b.lang));
}

// --- Language views -------------------------------------------------------------------------

/** What a page is showing: the C++ API, or what one language binds of it. */
export type ViewLang = 'cpp' | Lang;
export const VIEW_LANGS: ViewLang[] = ['cpp', 'py', 'js', 'lua'];
export const VIEW_LABEL: Record<ViewLang, string> = { cpp: 'C++', ...LANG_LABEL };
/** Spelling in URLs: ?lang=python */
export const VIEW_SLUG: Record<ViewLang, string> = { cpp: 'cpp', py: 'python', js: 'js', lua: 'lua' };

export function parseViewLang(slug: string | null | undefined): ViewLang | undefined {
  return VIEW_LANGS.find((l) => VIEW_SLUG[l] === slug?.toLowerCase() || l === slug?.toLowerCase());
}

/** Is anything on this page bound in the language? */
export function isBound(c: Compound, lang: Lang): boolean {
  if (c.kind !== 'namespace') return !!c.bindings?.[lang];
  return c.members.some((m) => m.bindings?.some((b) => b.lang === lang)) || !!c.extras?.some((b) => b.lang === lang);
}

export interface LangEntry {
  /** Anchor: the C++ member's, so search and cross-links land here in every view */
  id: string;
  binding: Binding;
  /** The C++ overloads behind it; empty for a binding-only name */
  members: Member[];
}

export interface LangSection {
  id: string;
  title: string;
  entries: LangEntry[];
}

const LANG_SECTIONS: [BindingKind, string, string][] = [
  ['ctor', 'constructors', 'Constructors'],
  ['static', 'static', 'Static methods'],
  ['property', 'properties', 'Properties'],
  ['method', 'methods', 'Methods'],
  ['function', 'functions', 'Functions'],
];

/** A page as one language sees it: its bound names, grouped by how they are used. */
export function languageSections(c: Compound, lang: Lang): LangSection[] {
  const groups = new Map<string, Member[]>();
  for (const m of c.members) groups.set(m.name, [...(groups.get(m.name) ?? []), m]);
  const used = new Set<string>();
  const unique = (id: string) => {
    let out = id;
    for (let n = 2; used.has(out); n++) out = `${id}-${n}`;
    used.add(out);
    return out;
  };
  const entries: LangEntry[] = [];
  for (const members of groups.values()) {
    for (const b of groupBindings(members)) {
      if (b.lang === lang) entries.push({ id: unique(members[0].id), binding: b, members });
    }
  }
  for (const b of c.extras ?? []) {
    if (b.lang === lang) entries.push({ id: unique(`${lang}-${b.name.split('.').pop()!.replace(/\W+/g, '_')}`), binding: b, members: [] });
  }
  return LANG_SECTIONS.map(([kind, id, title]) => ({ id, title, entries: entries.filter((e) => e.binding.kind === kind) })).filter(
    (s) => s.entries.length > 0,
  );
}
