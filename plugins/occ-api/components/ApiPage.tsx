import React, { type ReactNode, useEffect, useState } from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import { useHistory, useLocation } from '@docusaurus/router';
import Layout from '@theme/Layout';
import DocSidebar from '@theme/DocSidebar';
import TOC from '@theme/TOC';
import Heading from '@theme/Heading';
import Admonition from '@theme/Admonition';
import type { Binding, Doc, Lang, Member, Param, TypeText } from '../model';
import type { ChildSummary, PageData } from '../index';
import {
  bindingUsage,
  groupBindings,
  LANG_LABEL,
  LANGS,
  languageSections,
  memberSections,
  pagePath,
  parseViewLang,
  plainText,
  shortName,
  VIEW_LABEL,
  VIEW_LANGS,
  VIEW_SLUG,
  type LangEntry,
  type MemberGroup,
  type SidebarItem,
  type ViewLang,
} from '../pages';
import { EXTRAS_ANCHOR } from '../search';
import ApiSearch from './ApiSearch';
import styles from './styles.module.css';

const REPO = 'https://github.com/peterspackman/occ';

// --- Doc markup ---------------------------------------------------------------------------

function DocNodes({ nodes, base }: { nodes: Doc[] | undefined; base: string }): ReactNode {
  if (!nodes?.length) return null;
  return nodes.map((n, i) => <DocNode key={i} node={n} base={base} />);
}

function DocNode({ node, base }: { node: Doc; base: string }): ReactNode {
  if (typeof node === 'string') return node;
  const [tag, attrs, ...kids] = node;
  const inner = <DocNodes nodes={kids} base={base} />;
  switch (tag) {
    case 'p':
      return <p>{inner}</p>;
    case 'code':
      return <code>{inner}</code>;
    case 'pre':
      return (
        <pre>
          <code>{kids.join('')}</code>
        </pre>
      );
    case 'em':
      return <em>{inner}</em>;
    case 'b':
      return <strong>{inner}</strong>;
    case 'ul':
      return <ul>{inner}</ul>;
    case 'ol':
      return <ol>{inner}</ol>;
    case 'li':
      return <li>{inner}</li>;
    case 'link':
      return <Link href={attrs?.href}>{inner}</Link>;
    case 'ref':
      return <Link to={pagePath(attrs!.to, base) + (attrs!.m ? `#${attrs!.m}` : '')}>{inner}</Link>;
    case 'html':
      return <span dangerouslySetInnerHTML={{ __html: attrs!.html }} />;
    case 'note':
    case 'warning':
    case 'see':
      return (
        <Admonition type={tag === 'warning' ? 'warning' : 'note'} title={tag === 'see' ? 'See also' : undefined}>
          {inner}
        </Admonition>
      );
    default:
      return inner;
  }
}

// --- Signatures ---------------------------------------------------------------------------

const text = (t: TypeText | undefined) => (t ? plainText(t) : '');

function paramText(p: Param) {
  return `${text(p.type)}${p.name ? ` ${p.name}` : ''}${p.default ? ` = ${p.default}` : ''}`;
}

function ParamView({ p, base }: { p: Param; base: string }) {
  return (
    <>
      <DocNodes nodes={p.type} base={base} />
      {p.name && (
        <>
          {' '}
          <span className={styles.paramName}>{p.name}</span>
        </>
      )}
      {p.default && <> = {p.default}</>}
    </>
  );
}

function TemplateLine({ params, base }: { params: Param[] | undefined; base: string }) {
  if (!params) return null;
  return (
    <span className={styles.template}>
      template &lt;
      {params.map((p, i) => (
        <React.Fragment key={i}>
          {i > 0 && ', '}
          <ParamView p={p} base={base} />
        </React.Fragment>
      ))}
      &gt;{'\n'}
    </span>
  );
}

function Signature({ m, base }: { m: Member; base: string }) {
  const name = <span className={styles.name}>{m.name}</span>;
  const type = m.type.length > 0 && (
    <>
      <DocNodes nodes={m.type} base={base} />{' '}
    </>
  );
  let body: ReactNode;
  if (m.kind === 'function') {
    const flat = `${text(m.type)} ${m.name}(${m.params.map(paramText).join(', ')}) ${m.qualifiers}`;
    const wrap = flat.length > 80 && m.params.length > 1;
    body = (
      <>
        {m.static && 'static '}
        {m.virtual && 'virtual '}
        {type}
        {name}(
        {m.params.map((p, i) => (
          <React.Fragment key={i}>
            {wrap ? '\n    ' : i > 0 ? ' ' : ''}
            <ParamView p={p} base={base} />
            {i < m.params.length - 1 && ','}
          </React.Fragment>
        ))}
        {wrap && '\n'})
        {m.qualifiers && ` ${m.qualifiers}`}
      </>
    );
  } else if (m.kind === 'typedef') {
    body = (
      <>
        using {name} = <DocNodes nodes={m.type} base={base} />
      </>
    );
  } else if (m.kind === 'enum') {
    body = (
      <>
        enum {name}
        {m.enumValues?.length ? ` { ${m.enumValues.map((v) => v.name).join(', ')} }` : ''}
      </>
    );
  } else {
    body = (
      <>
        {m.static && 'static '}
        {type}
        {name}
        {m.initializer && ` ${m.initializer}`}
      </>
    );
  }
  return (
    <pre className={styles.signature}>
      <code>
        <TemplateLine params={m.templateParams} base={base} />
        {body}
      </code>
    </pre>
  );
}

// --- Members ------------------------------------------------------------------------------

function MemberDocs({ m, base }: { m: Member; base: string }) {
  const documented = m.params.filter((p) => p.doc);
  const enumDocs = m.enumValues?.filter((v) => v.brief.length);
  return (
    <div className={styles.memberDocs}>
      <DocNodes nodes={m.brief} base={base} />
      <DocNodes nodes={m.details} base={base} />
      {documented.length > 0 && (
        <dl className={styles.params}>
          {documented.map((p) => (
            <React.Fragment key={p.name}>
              <dt>
                <code>{p.name}</code>
              </dt>
              <dd>
                <DocNodes nodes={p.doc} base={base} />
              </dd>
            </React.Fragment>
          ))}
        </dl>
      )}
      {m.returns && (
        <div className={styles.returns}>
          <span className={styles.returnsLabel}>Returns</span>
          <DocNodes nodes={m.returns} base={base} />
        </div>
      )}
      {enumDocs && enumDocs.length > 0 && (
        <dl className={styles.params}>
          {enumDocs.map((v) => (
            <React.Fragment key={v.name}>
              <dt>
                <code>{v.name}</code>
              </dt>
              <dd>
                <DocNodes nodes={v.brief} base={base} />
              </dd>
            </React.Fragment>
          ))}
        </dl>
      )}
    </div>
  );
}

const LANG_SHORT: Record<Lang, string> = { py: 'Python', js: 'JS', lua: 'Lua' };

function BindingRow({ bindings, cls }: { bindings: Binding[]; cls?: Partial<Record<Lang, string>> }) {
  if (!bindings.length) return null;
  return (
    <ul className={styles.bindings} aria-label="Bindings">
      {bindings.map((b) => (
        <li key={`${b.lang}:${b.kind}:${b.name}`}>
          <span className={styles.lang}>{LANG_SHORT[b.lang]}</span>
          <code>{bindingUsage(b, cls)}</code>
        </li>
      ))}
    </ul>
  );
}

function Group({ g, base, cls }: { g: MemberGroup; base: string; cls?: Partial<Record<Lang, string>> }) {
  return (
    <section className={styles.group}>
      <Heading as="h3" id={g.id} className={styles.groupHeading}>
        <code>{g.name}</code>
      </Heading>
      <BindingRow bindings={groupBindings(g.overloads)} cls={cls} />
      {g.overloads.map((m, i) => (
        <div key={m.id} id={i > 0 ? m.id : undefined} className={styles.overload}>
          <Signature m={m} base={base} />
          <MemberDocs m={m} base={base} />
        </div>
      ))}
    </section>
  );
}

// --- Language view -----------------------------------------------------------------------

const STORAGE_KEY = 'occ-api-lang';

/**
 * The language the reader is browsing in. Pages are rendered as C++ at build time; after
 * hydration ?lang= or the last choice (localStorage) switches the view. Choosing one updates
 * both, so the address can be shared.
 */
function useViewLang(): [ViewLang, (l: ViewLang) => void] {
  const [lang, setLangState] = useState<ViewLang>('cpp');
  const history = useHistory();
  const { search } = useLocation();
  useEffect(() => {
    const fromUrl = parseViewLang(new URLSearchParams(search).get('lang'));
    let stored: ViewLang | undefined;
    try {
      stored = parseViewLang(localStorage.getItem(STORAGE_KEY));
    } catch {
      stored = undefined;
    }
    setLangState(fromUrl ?? stored ?? 'cpp');
  }, [search]);
  const setLang = (l: ViewLang) => {
    setLangState(l);
    try {
      localStorage.setItem(STORAGE_KEY, l);
    } catch {
      // Private mode: the choice lasts for this page only.
    }
    const params = new URLSearchParams(window.location.search);
    if (l === 'cpp') params.delete('lang');
    else params.set('lang', VIEW_SLUG[l]);
    const q = params.toString();
    history.replace({ pathname: window.location.pathname, search: q ? `?${q}` : '', hash: window.location.hash });
  };
  return [lang, setLang];
}

function LangSwitch({ lang, setLang }: { lang: ViewLang; setLang: (l: ViewLang) => void }) {
  return (
    <div className={styles.langSwitch} role="group" aria-label="Language">
      {VIEW_LANGS.map((l) => (
        <button key={l} type="button" aria-pressed={l === lang} className={clsx(l === lang && styles.langActive)} onClick={() => setLang(l)}>
          {VIEW_LABEL[l]}
        </button>
      ))}
    </div>
  );
}

/** A variable name for examples: Wavefunction -> wfn-style "wavefunction" */
const instanceName = (cls: string) => cls.charAt(0).toLowerCase() + cls.slice(1);

function usage(b: Binding, cls?: Partial<Record<Lang, string>>) {
  const u = bindingUsage(b, cls);
  if (b.kind !== 'method' && b.kind !== 'property') return u;
  const owner = cls?.[b.lang]?.split('.').pop();
  return owner ? `${instanceName(owner)}${u}` : u;
}

/** Calls as the language writes them: one line per overload, receiver included. */
function nativeLines(b: Binding, cls?: Partial<Record<Lang, string>>): string[] {
  if (!b.sigs?.length) return [usage(b, cls)];
  const owner = cls?.[b.lang];
  const inst = owner ? instanceName(owner.split('.').pop()!) : '';
  const name = b.name.split('.').pop()!;
  const head =
    b.kind === 'ctor' ? owner ?? name : b.kind === 'static' ? `${owner ?? ''}.${name}` : b.kind === 'function' ? b.name : `${inst}.${name}`;
  return b.sigs.map((sig) =>
    b.kind === 'property' ? `${head}: ${sig.returns ?? '?'}` : `${head}(${sig.params ?? ''})${sig.returns ? ` -> ${sig.returns}` : ''}`,
  );
}

function LangEntryView({ e, lang, base, cls }: { e: LangEntry; lang: Lang; base: string; cls?: Partial<Record<Lang, string>> }) {
  return (
    <section className={styles.group}>
      <Heading as="h3" id={e.id} className={styles.groupHeading}>
        <code>{e.binding.name.split('.').pop()}</code>
      </Heading>
      <pre className={styles.signature}>
        <code>{nativeLines(e.binding, cls).join('\n')}</code>
      </pre>
      {e.binding.doc && (
        <div className={styles.memberDocs}>
          {e.binding.doc.split(/\n\s*\n/).map((para, i) => (
            <p key={i}>{para}</p>
          ))}
        </div>
      )}
      {e.members.length === 0 ? (
        !e.binding.doc && <p className={styles.extrasNote}>Added by the {LANG_LABEL[lang]} bindings; there is no C++ member behind it.</p>
      ) : (
        <>
          {/* C++ docs read as this entry's only when there's one C++ overload to describe */}
          {!e.binding.doc && e.members.length === 1 && <MemberDocs m={e.members[0]} base={base} />}
          <details className={styles.cpp}>
            <summary>{e.members.length > 1 ? `C++ (${e.members.length} overloads)` : 'C++'}</summary>
            {e.members.map((m) => (
              <div key={m.id} className={styles.overload}>
                <Signature m={m} base={base} />
                {(e.binding.doc || e.members.length > 1) && <MemberDocs m={m} base={base} />}
              </div>
            ))}
          </details>
        </>
      )}
    </section>
  );
}

// --- Page ---------------------------------------------------------------------------------

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

type Sidebars = Record<ViewLang, SidebarItem[]>;

export default function ApiPage({ page, sidebar }: { page: PageData; sidebar: Sidebars }) {
  const { compound: c, base, version, crumbs, childSummaries } = page;
  const { pathname } = useLocation();
  const [lang, setLang] = useViewLang();
  const isNamespace = c.kind === 'namespace';
  const tongue: Lang | null = lang === 'cpp' ? null : lang;
  // A class the language doesn't bind is shown as C++, with a note.
  const unbound = tongue !== null && !isNamespace && !c.bindings?.[tongue];
  const view: Lang | null = unbound ? null : tongue;

  const sections = view ? [] : memberSections(c);
  const langSections = view ? languageSections(c, view) : [];
  const visible = (k: ChildSummary) => !tongue || k.langs.includes(tongue);
  const namespaces = childSummaries.filter((k) => k.kind === 'namespace' && visible(k));
  const classes = childSummaries.filter((k) => k.kind !== 'namespace' && visible(k));
  const boundName = view && !isNamespace ? c.bindings![view]! : null;
  const title = c.id === 'occ' ? (tongue ? `occ ${LANG_LABEL[tongue]} API` : 'occ API reference') : (boundName?.split('.').pop() ?? shortName(c.name));
  const header = c.file?.replace(/^include\//, '');

  const toc = [
    ...(namespaces.length ? [{ value: 'Namespaces', id: 'namespaces', level: 2 }] : []),
    ...(classes.length ? [{ value: 'Classes', id: 'classes', level: 2 }] : []),
    ...sections.flatMap((s) => [
      { value: s.title, id: s.id, level: 2 },
      ...s.groups.map((g) => ({ value: `<code>${escapeHtml(g.name)}</code>`, id: g.id, level: 3 })),
    ]),
    ...langSections.flatMap((s) => [
      { value: s.title, id: s.id, level: 2 },
      ...s.entries.map((e) => ({ value: `<code>${escapeHtml(e.binding.name.split('.').pop()!)}</code>`, id: e.id, level: 3 })),
    ]),
    ...(!view && c.extras?.length ? [{ value: 'Only in the bindings', id: EXTRAS_ANCHOR, level: 2 }] : []),
  ];

  return (
    <Layout
      title={c.id === 'occ' ? 'API reference' : `${c.name} | API`}
      description={plainText(c.brief) || `${c.name} in the occ ${version} API: C++, Python, JavaScript and Lua`}>
      <div className={styles.root}>
        <aside className={clsx('theme-doc-sidebar-container', styles.sidebar)}>
          <div className={styles.sidebarViewport}>
            <DocSidebar key={lang} sidebar={sidebar[lang] as never} path={pathname} onCollapse={() => {}} isHidden={false} />
          </div>
        </aside>
        <main className={styles.main}>
          <div className="container padding-top--md padding-bottom--lg">
            <div className="row">
              <div className={clsx('col', styles.content)}>
                <div className={styles.toolbar}>
                  <ApiSearch />
                  <LangSwitch lang={lang} setLang={setLang} />
                </div>
                <nav className={styles.crumbs} aria-label="Namespace">
                  {crumbs.map((cr) => (
                    <React.Fragment key={cr.path}>
                      <Link to={cr.path}>{cr.label}</Link>
                      <span aria-hidden> :: </span>
                    </React.Fragment>
                  ))}
                </nav>
                <article className="markdown">
                  <header className={styles.header}>
                    <Heading as="h1" className={styles.title}>
                      {title}
                      {c.id !== 'occ' && <span className={styles.kind}>{c.kind}</span>}
                    </Heading>
                    {unbound && (
                      <p className={styles.notice}>
                        {shortName(c.name)} isn’t bound in {LANG_LABEL[tongue!]}, so this is its C++ API.
                      </p>
                    )}
                    {c.templateParams && !view && (
                      <pre className={styles.signature}>
                        <code>
                          <TemplateLine params={c.templateParams} base={base} />
                          {c.kind} {shortName(c.name)}
                        </code>
                      </pre>
                    )}
                    <dl className={styles.facts}>
                      {view && boundName && (
                        <>
                          <dt>{LANG_LABEL[view]}</dt>
                          <dd>
                            <code>{boundName}</code>
                          </dd>
                          <dt>C++</dt>
                          <dd>
                            <code>{c.name}</code>
                          </dd>
                        </>
                      )}
                      {header && !isNamespace && (
                        <>
                          <dt>Header</dt>
                          <dd>
                            <code>#include &lt;{header}&gt;</code>
                          </dd>
                        </>
                      )}
                      {c.bases && !view && (
                        <>
                          <dt>Inherits</dt>
                          <dd>
                            {c.bases.map((b, i) => (
                              <React.Fragment key={i}>
                                {i > 0 && ', '}
                                <code>
                                  <DocNodes nodes={b} base={base} />
                                </code>
                              </React.Fragment>
                            ))}
                          </dd>
                        </>
                      )}
                      {!view &&
                        LANGS.filter((l) => c.bindings?.[l]).map((l) => (
                          <React.Fragment key={l}>
                            <dt>{LANG_LABEL[l]}</dt>
                            <dd>
                              <code>{c.bindings![l]}</code>
                            </dd>
                          </React.Fragment>
                        ))}
                      {c.aliases && !view && (
                        <>
                          <dt>Also as</dt>
                          <dd>
                            {c.aliases.map((a, i) => (
                              <React.Fragment key={a}>
                                {i > 0 && ', '}
                                <code>{a}</code>
                              </React.Fragment>
                            ))}
                          </dd>
                        </>
                      )}
                      {c.file && !isNamespace && (
                        <>
                          <dt>Source</dt>
                          <dd>
                            <Link href={`${REPO}/blob/v${version}/${c.file}#L${c.line}`}>{`${c.file}:${c.line}`}</Link>
                          </dd>
                        </>
                      )}
                    </dl>
                  </header>

                  <DocNodes nodes={c.brief} base={base} />
                  <DocNodes nodes={c.details} base={base} />

                  {namespaces.length > 0 && (
                    <>
                      <Heading as="h2" id="namespaces">
                        Namespaces
                      </Heading>
                      <ChildList items={namespaces} base={base} />
                    </>
                  )}
                  {classes.length > 0 && (
                    <>
                      <Heading as="h2" id="classes">
                        Classes
                      </Heading>
                      <ChildList items={classes} base={base} />
                    </>
                  )}

                  {sections.map((s) => (
                    <section key={s.id}>
                      <Heading as="h2" id={s.id}>
                        {s.title}
                      </Heading>
                      {s.groups.map((g) => (
                        <Group key={g.id} g={g} base={base} cls={c.bindings} />
                      ))}
                    </section>
                  ))}

                  {view &&
                    langSections.map((s) => (
                      <section key={s.id}>
                        <Heading as="h2" id={s.id}>
                          {s.title}
                        </Heading>
                        {s.entries.map((e) => (
                          <LangEntryView key={e.id} e={e} lang={view} base={base} cls={c.bindings} />
                        ))}
                      </section>
                    ))}
                  {view && isNamespace && langSections.length === 0 && namespaces.length + classes.length === 0 && (
                    <p className={styles.extrasNote}>Nothing in this namespace is bound in {LANG_LABEL[view]}.</p>
                  )}

                  {!view && c.extras && c.extras.length > 0 && (
                    <section>
                      <Heading as="h2" id={EXTRAS_ANCHOR}>
                        Only in the bindings
                      </Heading>
                      <p className={styles.extrasNote}>
                        {isNamespace
                          ? 'Functions the Python, JavaScript or Lua modules add on top of the C++ API.'
                          : 'Conveniences the bindings add, with no C++ member of the same name.'}
                      </p>
                      {LANGS.map((l) => {
                        const list = c.extras!.filter((b) => b.lang === l);
                        return list.length ? (
                          <div key={l} className={styles.extrasLang}>
                            <span className={styles.lang}>{LANG_LABEL[l]}</span>
                            <BindingRow bindings={list} cls={c.bindings} />
                          </div>
                        ) : null;
                      })}
                    </section>
                  )}
                </article>
              </div>
              {toc.length > 0 && (
                <div className={clsx('col col--3', styles.tocCol)}>
                  <TOC key={lang} toc={toc} minHeadingLevel={2} maxHeadingLevel={3} className={styles.toc} />
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
    </Layout>
  );
}

function ChildList({ items, base }: { items: ChildSummary[]; base: string }) {
  return (
    <dl className={styles.children}>
      {items.map((k) => (
        <React.Fragment key={k.id}>
          <dt>
            <Link to={pagePath(k.id, base)}>
              <code>{k.name}</code>
            </Link>
          </dt>
          <dd>{k.brief.length ? <DocNodes nodes={k.brief} base={base} /> : null}</dd>
        </React.Fragment>
      ))}
    </dl>
  );
}
