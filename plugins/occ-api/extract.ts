// Turns Doxygen's XML output into the API model (./model.ts).
//
// Doxygen writes one XML file per compound. We parse each with a streaming parser into a
// minimal tree, keep public classes, structs and namespaces, and convert their docs to a
// compact markup. Doxygen repeats a class under every namespace that `using`-imports it; we
// keep one copy, under the namespace its header lives in, and point every link at that copy.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Parser } from 'htmlparser2';
import type { ApiModel, Compound, CompoundKind, Doc, DocElement, Member, MemberKind, Param, TypeText } from './model';

interface Node {
  tag: string;
  attrs: Record<string, string>;
  children: (Node | string)[];
}

function parseXml(xml: string): Node {
  const root: Node = { tag: '#root', attrs: {}, children: [] };
  const stack: Node[] = [root];
  const parser = new Parser(
    {
      onopentag(tag, attrs) {
        const node: Node = { tag, attrs, children: [] };
        stack[stack.length - 1].children.push(node);
        stack.push(node);
      },
      ontext(text) {
        stack[stack.length - 1].children.push(text);
      },
      onclosetag() {
        stack.pop();
      },
    },
    { xmlMode: true, decodeEntities: true },
  );
  parser.write(xml);
  parser.end();
  return root;
}

const child = (n: Node | undefined, tag: string): Node | undefined =>
  n?.children.find((c): c is Node => typeof c !== 'string' && c.tag === tag);
const childrenOf = (n: Node | undefined, tag: string): Node[] =>
  (n?.children ?? []).filter((c): c is Node => typeof c !== 'string' && c.tag === tag);
const textOf = (n: Node | string | undefined): string =>
  n === undefined ? '' : typeof n === 'string' ? n : n.children.map(textOf).join('');

// --- What to keep -------------------------------------------------------------------------

const KINDS = new Set<CompoundKind>(['class', 'struct', 'union', 'namespace']);
const HIDDEN_SEGMENT = /^(\w+_)?(detail|details|impl|internal)$|^anonymous_namespace\{.*\}$|^@\d+$/;

export function isHidden(name: string): boolean {
  return !/^occ(::|$)/.test(name) || name.split('::').some((s) => HIDDEN_SEGMENT.test(s));
}

/** "occ::qm::Wavefunction" -> "occ/qm/Wavefunction"; template arguments become readable. */
export function compoundPath(name: string): string {
  return name
    .split('::')
    .map((s) => s.replace(/\s+/g, '').replace(/[<>,*&]+/g, '_').replace(/_+$/, ''))
    .join('/');
}

/** Namespace a header's path implies: include/occ/qm/wavefunction.h -> occ::qm */
function namespaceFromHeader(file: string): string[] {
  const parts = file.split('/');
  const start = parts.indexOf('include') + 1;
  return parts.slice(start, -1);
}

function sharedPrefix(a: string[], b: string[]): number {
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n++;
  return n;
}

// --- Raw compounds ------------------------------------------------------------------------

interface Raw {
  refid: string;
  kind: CompoundKind;
  name: string;
  def: Node;
  file?: string;
  line?: number;
}

function readCompounds(xmlDir: string): Raw[] {
  const raws: Raw[] = [];
  for (const f of readdirSync(xmlDir).sort()) {
    if (!/^(class|struct|union|namespace)/.test(f) || !f.endsWith('.xml')) continue;
    const def = child(child(parseXml(readFileSync(join(xmlDir, f), 'utf8')), 'doxygen'), 'compounddef');
    if (!def) continue;
    const kind = def.attrs.kind as CompoundKind;
    if (!KINDS.has(kind)) continue;
    if (kind !== 'namespace' && def.attrs.prot && def.attrs.prot !== 'public') continue;
    const location = child(def, 'location');
    raws.push({
      refid: def.attrs.id,
      kind,
      name: textOf(child(def, 'compoundname')).trim(),
      def,
      file: location?.attrs.file,
      line: location ? Number(location.attrs.line) : undefined,
    });
  }
  return raws;
}

/** For each set of copies of one class, choose the copy that lives in its header's namespace. */
function chooseCanonical(raws: Raw[]): { canonical: Raw[]; aliasOf: Map<string, Raw> } {
  const groups = new Map<string, Raw[]>();
  const canonical: Raw[] = [];
  for (const r of raws) {
    if (r.kind === 'namespace' || !r.file) {
      canonical.push(r);
      continue;
    }
    const key = `${r.file}:${r.line}:${r.name.split('::').pop()}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const aliasOf = new Map<string, Raw>();
  for (const group of groups.values()) {
    const expected = namespaceFromHeader(group[0].file!);
    const score = (r: Raw) => sharedPrefix(r.name.split('::').slice(0, -1), expected);
    const best = [...group].sort(
      (a, b) => score(b) - score(a) || a.name.length - b.name.length || a.name.localeCompare(b.name),
    )[0];
    canonical.push(best);
    for (const r of group) aliasOf.set(r.refid, best);
  }
  return { canonical, aliasOf };
}

// --- Conversion ---------------------------------------------------------------------------

interface Context {
  /** Doxygen compound refid -> canonical page id */
  pages: Map<string, string>;
  /** Doxygen member refid -> [page id, member anchor] */
  members: Map<string, [string, string]>;
}

const INLINE: Record<string, string> = {
  computeroutput: 'code',
  emphasis: 'em',
  bold: 'b',
};
const BLOCK_SECTIONS: Record<string, string> = { see: 'see', warning: 'warning', attention: 'warning' };

function squash(parts: Doc[]): Doc[] {
  const out: Doc[] = [];
  for (const p of parts) {
    if (typeof p === 'string' && typeof out[out.length - 1] === 'string') out[out.length - 1] += p;
    else out.push(p);
  }
  return out;
}

function trimEnds(parts: Doc[]): Doc[] {
  const out = squash(parts.map((p) => (typeof p === 'string' ? p.replace(/\s+/g, ' ') : p)));
  if (typeof out[0] === 'string') out[0] = out[0].trimStart();
  const last = out.length - 1;
  if (typeof out[last] === 'string') out[last] = (out[last] as string).trimEnd();
  return out.filter((p) => p !== '');
}

function refTo(ctx: Context, node: Node, inner: Doc[]): Doc[] {
  const id = node.attrs.refid;
  if (node.attrs.kindref === 'member') {
    const target = ctx.members.get(id);
    return target ? [['ref', { to: target[0], m: target[1] }, ...inner]] : inner;
  }
  const page = ctx.pages.get(id);
  return page ? [['ref', { to: page }, ...inner]] : inner;
}

function codeBlock(node: Node): string {
  const lines = childrenOf(node, 'codeline').map((line) => {
    const text = (n: Node | string): string =>
      typeof n === 'string' ? n : n.tag === 'sp' ? ' ' : n.children.map(text).join('');
    return text(line);
  });
  return lines.join('\n');
}

function formula(node: Node): string {
  return textOf(node)
    .trim()
    .replace(/^\$(.*)\$$/s, '$1')
    .replace(/^\\\[(.*)\\\]$/s, '$1')
    .trim();
}

interface Sections {
  returns: Doc[];
  params: Map<string, Doc[]>;
  templateParams: Map<string, Doc[]>;
}

/** Inline content of a node: text, code, emphasis and links. */
function inline(ctx: Context, node: Node): Doc[] {
  const out: Doc[] = [];
  for (const c of node.children) {
    if (typeof c === 'string') out.push(c);
    else if (c.tag in INLINE) out.push([INLINE[c.tag], null, ...squash(inline(ctx, c))]);
    else if (c.tag === 'ref') out.push(...refTo(ctx, c, squash(inline(ctx, c))));
    else if (c.tag === 'ulink') out.push(['link', { href: c.attrs.url }, ...squash(inline(ctx, c))]);
    else if (c.tag === 'formula') out.push(['math', null, formula(c)]);
    else if (c.tag === 'linebreak') out.push('\n');
    else if (c.tag === 'sp') out.push(' ');
    else out.push(...inline(ctx, c));
  }
  return out;
}

/** Block content of a description: paragraphs, lists, code and sections. */
function blocks(ctx: Context, node: Node | undefined, sections?: Sections): Doc[] {
  const out: Doc[] = [];
  if (!node) return out;
  for (const c of node.children) {
    if (typeof c === 'string') continue;
    if (c.tag === 'para') out.push(...para(ctx, c, sections));
    else out.push(...block(ctx, c, sections));
  }
  return out;
}

function para(ctx: Context, node: Node, sections?: Sections): Doc[] {
  const out: Doc[] = [];
  let run: Doc[] = [];
  const flush = () => {
    const text = trimEnds(run);
    if (text.length) out.push(['p', null, ...text] as DocElement);
    run = [];
  };
  for (const c of node.children) {
    if (typeof c !== 'string' && isBlock(c.tag)) {
      flush();
      out.push(...block(ctx, c, sections));
    } else if (typeof c === 'string') {
      run.push(c);
    } else {
      run.push(...inline(ctx, { ...node, children: [c] }));
    }
  }
  flush();
  return out;
}

const isBlock = (tag: string) =>
  ['programlisting', 'itemizedlist', 'orderedlist', 'simplesect', 'parameterlist', 'verbatim', 'xrefsect'].includes(tag);

function block(ctx: Context, node: Node, sections?: Sections): Doc[] {
  switch (node.tag) {
    case 'programlisting':
      return [['pre', null, codeBlock(node)]];
    case 'verbatim':
      return [['pre', null, textOf(node).replace(/^\n+|\s+$/g, '')]];
    case 'itemizedlist':
    case 'orderedlist':
      return [
        [
          node.tag === 'itemizedlist' ? 'ul' : 'ol',
          null,
          ...childrenOf(node, 'listitem').map((li): Doc => ['li', null, ...blocks(ctx, li, sections)]),
        ],
      ];
    case 'simplesect': {
      const content = blocks(ctx, node, sections);
      const kind = node.attrs.kind;
      if (kind === 'return') {
        sections?.returns.push(...content);
        return sections ? [] : content;
      }
      return [[BLOCK_SECTIONS[kind] ?? 'note', null, ...content]];
    }
    case 'parameterlist': {
      const target = node.attrs.kind === 'templateparam' ? sections?.templateParams : sections?.params;
      if (!target) return [];
      for (const item of childrenOf(node, 'parameteritem')) {
        const doc = blocks(ctx, child(item, 'parameterdescription'));
        for (const name of childrenOf(child(item, 'parameternamelist'), 'parametername')) {
          target.set(textOf(name).trim(), doc);
        }
      }
      return [];
    }
    case 'xrefsect':
      return blocks(ctx, child(node, 'xrefdescription'), sections);
    default:
      return blocks(ctx, node, sections);
  }
}

function typeText(ctx: Context, node: Node | undefined): TypeText {
  if (!node) return [];
  return trimEnds(inline(ctx, node));
}

function params(ctx: Context, nodes: Node[], docs?: Map<string, Doc[]>): Param[] {
  return nodes.map((p) => {
    const name = textOf(child(p, 'declname') ?? child(p, 'defname')).trim();
    const defval = child(p, 'defval');
    const param: Param = { name, type: typeText(ctx, child(p, 'type')) };
    if (defval) param.default = textOf(defval).trim();
    const doc = docs?.get(name);
    if (doc?.length) param.doc = doc;
    return param;
  });
}

/** What follows the parameter list in an args string: "const", "=delete", "noexcept" ... */
function qualifiers(args: string): string {
  let depth = 0;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '(') depth++;
    else if (args[i] === ')' && --depth === 0) return args.slice(i + 1).trim();
  }
  return '';
}

const MEMBER_KINDS: Record<string, MemberKind> = {
  function: 'function',
  variable: 'variable',
  typedef: 'typedef',
  enum: 'enum',
  define: 'define',
};

function memberAnchors(def: Node): Map<string, string> {
  const anchors = new Map<string, string>();
  const used = new Map<string, number>();
  for (const m of publicMembers(def)) {
    const base = textOf(child(m, 'name')).trim().replace(/[^A-Za-z0-9_]+/g, '_') || 'member';
    const n = (used.get(base) ?? 0) + 1;
    used.set(base, n);
    anchors.set(m.attrs.id, n === 1 ? base : `${base}-${n}`);
  }
  return anchors;
}

function publicMembers(def: Node): Node[] {
  return childrenOf(def, 'sectiondef')
    .flatMap((s) => childrenOf(s, 'memberdef'))
    .filter((m) => m.attrs.prot === 'public' && m.attrs.kind !== 'friend');
}

function member(ctx: Context, node: Node, anchor: string): Member {
  const sections: Sections = { returns: [], params: new Map(), templateParams: new Map() };
  const details = blocks(ctx, child(node, 'detaileddescription'), sections);
  const kind = MEMBER_KINDS[node.attrs.kind] ?? 'other';
  const m: Member = {
    id: anchor,
    kind,
    name: textOf(child(node, 'name')).trim(),
    type: typeText(ctx, child(node, 'type')),
    params: params(ctx, childrenOf(node, 'param'), sections.params),
    qualifiers: kind === 'function' ? qualifiers(textOf(child(node, 'argsstring'))) : '',
    brief: blocks(ctx, child(node, 'briefdescription')),
    details,
    line: Number(child(node, 'location')?.attrs.line ?? 0),
  };
  if (node.attrs.static === 'yes') m.static = true;
  if (node.attrs.virt && node.attrs.virt !== 'non-virtual') m.virtual = true;
  const init = child(node, 'initializer');
  if (init) m.initializer = textOf(init).trim();
  if (sections.returns.length) m.returns = sections.returns;
  const tparams = child(node, 'templateparamlist');
  if (tparams) m.templateParams = params(ctx, childrenOf(tparams, 'param'), sections.templateParams);
  if (kind === 'enum') {
    m.enumValues = childrenOf(node, 'enumvalue').map((v) => ({
      name: textOf(child(v, 'name')).trim(),
      // Auto-brief stops at the first full stop ("i.e."), so join the details back on.
      brief: joinParagraphs(blocks(ctx, child(v, 'briefdescription')), blocks(ctx, child(v, 'detaileddescription'))),
    }));
  }
  return m;
}

/** brief + details as one paragraph when both are single paragraphs. */
function joinParagraphs(a: Doc[], b: Doc[]): Doc[] {
  const isP = (d: Doc[]) => d.length === 1 && typeof d[0] !== 'string' && d[0][0] === 'p';
  if (!isP(a) || !isP(b)) return [...a, ...b];
  return [['p', null, ...squash([...(a[0] as DocElement).slice(2), ' ', ...(b[0] as DocElement).slice(2)] as Doc[])] as DocElement];
}

// --- Entry point --------------------------------------------------------------------------

export function extractApi(xmlDir: string, version: string): ApiModel {
  const raws = readCompounds(xmlDir).filter((r) => !isHidden(r.name));
  const { canonical, aliasOf } = chooseCanonical(raws);

  const ctx: Context = { pages: new Map(), members: new Map() };
  const canonicalOf = (r: Raw) => aliasOf.get(r.refid) ?? r;
  for (const r of raws) ctx.pages.set(r.refid, compoundPath(canonicalOf(r).name));

  // Member links: a copy's members map to the canonical copy's, matched by name and signature.
  const anchorsByRaw = new Map<string, Map<string, string>>();
  for (const r of canonical) anchorsByRaw.set(r.refid, memberAnchors(r.def));
  for (const r of raws) {
    const canon = canonicalOf(r);
    const page = compoundPath(canon.name);
    const anchors = anchorsByRaw.get(canon.refid)!;
    const bySignature = new Map<string, string>();
    for (const m of publicMembers(canon.def)) {
      bySignature.set(textOf(child(m, 'name')) + textOf(child(m, 'argsstring')), anchors.get(m.attrs.id)!);
    }
    for (const m of publicMembers(r.def)) {
      const anchor = bySignature.get(textOf(child(m, 'name')) + textOf(child(m, 'argsstring')));
      if (anchor) ctx.members.set(m.attrs.id, [page, anchor]);
    }
  }

  const compounds: Record<string, Compound> = {};
  for (const r of canonical) {
    const id = compoundPath(r.name);
    const anchors = anchorsByRaw.get(r.refid)!;
    const sections: Sections = { returns: [], params: new Map(), templateParams: new Map() };
    const c: Compound = {
      id,
      kind: r.kind,
      name: r.name,
      brief: blocks(ctx, child(r.def, 'briefdescription')),
      details: blocks(ctx, child(r.def, 'detaileddescription'), sections),
      members: publicMembers(r.def).map((m) => member(ctx, m, anchors.get(m.attrs.id)!)),
    };
    if (r.file) c.file = r.file;
    if (r.line) c.line = r.line;
    const tparams = child(r.def, 'templateparamlist');
    if (tparams) c.templateParams = params(ctx, childrenOf(tparams, 'param'), sections.templateParams);
    const bases = childrenOf(r.def, 'basecompoundref').map((b) => refTo(ctx, b, [textOf(b).trim()]));
    if (bases.length) c.bases = bases;
    const aliases = raws.filter((o) => o !== r && aliasOf.get(o.refid) === r).map((o) => o.name).sort();
    if (aliases.length) c.aliases = aliases;
    if (r.kind === 'namespace') {
      const kids = [...childrenOf(r.def, 'innernamespace'), ...childrenOf(r.def, 'innerclass')]
        .map((n) => ctx.pages.get(n.attrs.refid))
        .filter((p): p is string => !!p && p.startsWith(id + '/'));
      c.children = [...new Set(kids)].sort();
    }
    compounds[id] = c;
  }
  return { version, compounds };
}
