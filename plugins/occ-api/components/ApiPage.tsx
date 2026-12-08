import React, { type ReactNode } from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import { useLocation } from '@docusaurus/router';
import Layout from '@theme/Layout';
import DocSidebar from '@theme/DocSidebar';
import TOC from '@theme/TOC';
import Heading from '@theme/Heading';
import Admonition from '@theme/Admonition';
import type { Binding, Doc, Lang, Member, Param, TypeText } from '../model';
import type { PageData } from '../index';
import { bindingUsage, groupBindings, LANG_LABEL, LANGS, memberSections, pagePath, plainText, shortName, type MemberGroup, type SidebarItem } from '../pages';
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

// --- Page ---------------------------------------------------------------------------------

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export default function ApiPage({ page, sidebar }: { page: PageData; sidebar: SidebarItem[] }) {
  const { compound: c, base, version, crumbs, childSummaries } = page;
  const { pathname } = useLocation();
  const sections = memberSections(c);
  const namespaces = childSummaries.filter((k) => k.kind === 'namespace');
  const classes = childSummaries.filter((k) => k.kind !== 'namespace');
  const title = c.id === 'occ' ? 'occ API reference' : shortName(c.name);
  const header = c.file?.replace(/^include\//, '');

  const toc = [
    ...(namespaces.length ? [{ value: 'Namespaces', id: 'namespaces', level: 2 }] : []),
    ...(classes.length ? [{ value: 'Classes', id: 'classes', level: 2 }] : []),
    ...sections.flatMap((s) => [
      { value: s.title, id: s.id, level: 2 },
      ...s.groups.map((g) => ({ value: `<code>${escapeHtml(g.name)}</code>`, id: g.id, level: 3 })),
    ]),
    ...(c.extras?.length ? [{ value: 'Only in the bindings', id: 'bindings-only', level: 2 }] : []),
  ];

  return (
    <Layout title={c.id === 'occ' ? 'API reference' : `${c.name} | API`} description={plainText(c.brief) || `${c.name} in the occ ${version} API: C++, Python, JavaScript and Lua`}>
      <div className={styles.root}>
        <aside className={clsx('theme-doc-sidebar-container', styles.sidebar)}>
          <div className={styles.sidebarViewport}>
            <DocSidebar sidebar={sidebar as never} path={pathname} onCollapse={() => {}} isHidden={false} />
          </div>
        </aside>
        <main className={styles.main}>
          <div className="container padding-top--md padding-bottom--lg">
            <div className="row">
              <div className={clsx('col', styles.content)}>
                <ApiSearch />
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
                    {c.templateParams && (
                      <pre className={styles.signature}>
                        <code>
                          <TemplateLine params={c.templateParams} base={base} />
                          {c.kind} {shortName(c.name)}
                        </code>
                      </pre>
                    )}
                    <dl className={styles.facts}>
                      {header && c.kind !== 'namespace' && (
                        <>
                          <dt>Header</dt>
                          <dd>
                            <code>#include &lt;{header}&gt;</code>
                          </dd>
                        </>
                      )}
                      {c.bases && (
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
                      {LANGS.filter((l) => c.bindings?.[l]).map((l) => (
                        <React.Fragment key={l}>
                          <dt>{LANG_LABEL[l]}</dt>
                          <dd>
                            <code>{c.bindings![l]}</code>
                          </dd>
                        </React.Fragment>
                      ))}
                      {c.aliases && (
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
                      {c.file && c.kind !== 'namespace' && (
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

                  {c.extras && c.extras.length > 0 && (
                    <section>
                      <Heading as="h2" id="bindings-only">
                        Only in the bindings
                      </Heading>
                      <p className={styles.extrasNote}>
                        {c.kind === 'namespace'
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
                  <TOC toc={toc} minHeadingLevel={2} maxHeadingLevel={3} className={styles.toc} />
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
    </Layout>
  );
}

function ChildList({ items, base }: { items: PageData['childSummaries']; base: string }) {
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
