// Docusaurus plugin: the occ C++ API reference, one page per namespace and class.
//
// Reads the committed model (see scripts/gen-api.ts) and adds a route per compound. Pages are
// data plus one React template, not generated MDX, so nothing is compiled per page. Each page
// loads only its own data module; the sidebar tree is one shared module, fetched once.

import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import katex from 'katex';
import type { LoadContext, Plugin } from '@docusaurus/types';
import type { ApiModel, Compound, Doc, Lang } from './model';
import { buildSidebar, isBound, LANGS, pagePath, shortName } from './pages';
import { buildSearchIndex } from './search';
import { parseModel } from './serialize';

export interface ChildSummary {
  id: string;
  kind: Compound['kind'];
  name: string;
  brief: Doc[];
  /** Languages that bind it (anything inside it, for a namespace) */
  langs: Lang[];
}

export interface PageData {
  version: string;
  base: string;
  compound: Compound;
  crumbs: { label: string; path: string }[];
  childSummaries: ChildSummary[];
}

/** Formulas become KaTeX HTML here, so pages need no KaTeX JavaScript. */
function renderMath(docs: Doc[]): Doc[] {
  return docs.map((d) => {
    if (typeof d === 'string') return d;
    const [tag, attrs, ...kids] = d;
    if (tag === 'math') {
      const html = katex.renderToString(String(kids[0] ?? ''), { throwOnError: false, output: 'html' });
      return ['html', { html }];
    }
    return [tag, attrs, ...renderMath(kids)];
  });
}

/** Every Doc[] in a compound, math rendered. Types and signatures hold no math. */
function withMath(c: Compound): Compound {
  return {
    ...c,
    brief: renderMath(c.brief),
    details: renderMath(c.details),
    members: c.members.map((m) => ({
      ...m,
      brief: renderMath(m.brief),
      details: renderMath(m.details),
      returns: m.returns && renderMath(m.returns),
      params: m.params.map((p) => (p.doc ? { ...p, doc: renderMath(p.doc) } : p)),
    })),
  };
}

function crumbs(id: string, compounds: Record<string, Compound>, base: string) {
  const parts = id.split('/');
  return parts.slice(0, -1).map((_, i) => {
    const ancestor = parts.slice(0, i + 1).join('/');
    return { label: compounds[ancestor] ? shortName(compounds[ancestor].name) : parts[i], path: pagePath(ancestor, base) };
  });
}

/** Data file name: readable, plus a hash because occ/io/basis and occ/io/Basis clash on case-insensitive disks. */
function dataName(id: string): string {
  return `${id.replace(/\//g, '.')}-${createHash('sha1').update(id).digest('hex').slice(0, 6)}`;
}

export default function occApiPlugin(context: LoadContext): Plugin<ApiModel> {
  const dataFile = join(__dirname, 'data/occ-api.json');
  const base = `${context.baseUrl.replace(/\/$/, '')}/api`;

  return {
    name: 'occ-api',

    getPathsToWatch() {
      return [dataFile];
    },

    async loadContent() {
      return parseModel(await readFile(dataFile, 'utf8'));
    },

    async contentLoaded({ content, actions }) {
      const { compounds, version } = content;
      // One tree for the C++ view and one per language; a single module, fetched once.
      const sidebars = { cpp: buildSidebar(compounds, base), ...Object.fromEntries(LANGS.map((l) => [l, buildSidebar(compounds, base, l)])) };
      const sidebar = await actions.createData('sidebar.json', JSON.stringify(sidebars));

      // Which languages reach into each compound, counting everything below a namespace.
      const langsOf = new Map<string, Lang[]>();
      const reach = (id: string): Lang[] => {
        if (langsOf.has(id)) return langsOf.get(id)!;
        const c = compounds[id];
        const found = new Set(LANGS.filter((l) => isBound(c, l)));
        for (const k of c.children ?? []) if (compounds[k]) for (const l of reach(k)) found.add(l);
        const out = LANGS.filter((l) => found.has(l));
        langsOf.set(id, out);
        return out;
      };
      // Not a route module: the search box imports it on first focus (see components/ApiSearch).
      await actions.createData('search.json', JSON.stringify(buildSearchIndex(content, base)));

      await Promise.all(
        Object.values(compounds).map(async (c) => {
          const data: PageData = {
            version,
            base,
            compound: withMath(c),
            crumbs: crumbs(c.id, compounds, base),
            childSummaries: (c.children ?? [])
              .filter((k) => compounds[k])
              .map((k) => ({ id: k, kind: compounds[k].kind, name: shortName(compounds[k].name), brief: renderMath(compounds[k].brief), langs: reach(k) })),
          };
          const page = await actions.createData(`page-${dataName(c.id)}.json`, JSON.stringify(data));
          actions.addRoute({
            path: pagePath(c.id, base),
            component: '@site/plugins/occ-api/components/ApiPage',
            exact: true,
            modules: { page, sidebar },
          });
        }),
      );
    },
  };
}
