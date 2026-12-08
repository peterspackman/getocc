import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { useHistory } from '@docusaurus/router';
import { search, type SearchIndex } from '../search';
import styles from './search.module.css';

// One fetch per session, shared by every page; started on first focus or keypress.
let indexPromise: Promise<SearchIndex> | null = null;
function loadIndex(): Promise<SearchIndex> {
  indexPromise ??= import('@generated/occ-api/default/search.json').then((m) => (m.default ?? m) as SearchIndex);
  return indexPromise;
}

export default function ApiSearch() {
  const history = useHistory();
  const input = useRef<HTMLInputElement>(null);
  const [index, setIndex] = useState<SearchIndex | null>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);

  const warm = useCallback(() => {
    if (!index) loadIndex().then(setIndex);
  }, [index]);

  const hits = useMemo(() => (index ? search(index, query) : []), [index, query]);
  useEffect(() => setActive(0), [query]);

  // "/" focuses the box from anywhere on the page.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key !== '/' || e.metaKey || e.ctrlKey || t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      e.preventDefault();
      input.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const go = (path: string) => {
    setOpen(false);
    setQuery('');
    input.current?.blur();
    history.push(path);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') setActive((a) => Math.min(a + 1, hits.length - 1));
    else if (e.key === 'ArrowUp') setActive((a) => Math.max(a - 1, 0));
    else if (e.key === 'Enter' && hits[active]) go(hits[active].path);
    else if (e.key === 'Escape') {
      setQuery('');
      input.current?.blur();
      return;
    } else return;
    e.preventDefault();
  };

  const showList = open && query.trim() !== '';

  return (
    <div className={styles.search} role="search">
      <input
        ref={input}
        className={styles.input}
        type="search"
        placeholder="Jump to a class or function  /"
        aria-label="Search the C++ API"
        aria-expanded={showList}
        aria-controls="api-search-results"
        aria-activedescendant={showList && hits[active] ? `api-hit-${active}` : undefined}
        role="combobox"
        autoComplete="off"
        spellCheck={false}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onFocus={() => {
          warm();
          setOpen(true);
        }}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        onPointerEnter={warm}
      />
      {showList && (
        <ul id="api-search-results" className={styles.results} role="listbox">
          {!index && <li className={styles.empty}>Loading…</li>}
          {index && hits.length === 0 && <li className={styles.empty}>Nothing in the C++ API matches “{query.trim()}”.</li>}
          {hits.map((h, i) => (
            <li
              key={h.path}
              id={`api-hit-${i}`}
              role="option"
              aria-selected={i === active}
              className={clsx(styles.hit, i === active && styles.active)}
              // mousedown, not click: click would fire after the input's blur closed the list.
              onMouseDown={(e) => {
                e.preventDefault();
                go(h.path);
              }}
              onMouseEnter={() => setActive(i)}
            >
              <code className={styles.label}>{h.label}</code>
              <span className={styles.scope}>
                {h.kind} in {h.scope || 'occ'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
