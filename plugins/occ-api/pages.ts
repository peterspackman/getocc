// Pure helpers shared by the plugin (Node) and the page template (browser).

import type { Binding, Compound, Doc, Lang, Member } from './model';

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

/** Namespace tree: a category per namespace (linking to its page), a link per class. */
export function buildSidebar(compounds: Record<string, Compound>, base = '/api'): SidebarItem[] {
  const item = (id: string): SidebarItem => {
    const c = compounds[id];
    const label = shortName(c.name);
    if (c.kind !== 'namespace') return { type: 'link', label, href: pagePath(id, base) };
    const kids = (c.children ?? []).filter((k) => compounds[k]);
    const namespaces = kids.filter((k) => compounds[k].kind === 'namespace').sort(byLabel(compounds));
    const classes = kids.filter((k) => compounds[k].kind !== 'namespace').sort(byLabel(compounds));
    return {
      type: 'category',
      label,
      href: pagePath(id, base),
      items: [...namespaces, ...classes].map(item),
      collapsed: true,
      collapsible: true,
      className: 'api-sidebar-namespace',
    };
  };
  const root = compounds.occ;
  if (!root) return [];
  const top = item('occ') as Extract<SidebarItem, { type: 'category' }>;
  return [{ type: 'link', label: 'occ', href: pagePath('occ', base), className: 'api-sidebar-home' }, ...top.items];
}

const byLabel = (compounds: Record<string, Compound>) => (a: string, b: string) =>
  shortName(compounds[a].name).localeCompare(shortName(compounds[b].name), 'en', { sensitivity: 'base' });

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
