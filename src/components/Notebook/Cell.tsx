import React, { useEffect, useRef, useState } from 'react';
import { EditorView, keymap, lineNumbers } from '@codemirror/view';
import { EditorState } from '@codemirror/state';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { javascript, localCompletionSource, scopeCompletionSource } from '@codemirror/lang-javascript';
import { acceptCompletion, autocompletion, completionKeymap } from '@codemirror/autocomplete';
import { bracketMatching, syntaxHighlighting, HighlightStyle } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import type { CellHandle, Notebook } from '@site/src/lib/notebook/runtime';
import MolView from '../MolView';
import styles from './styles.module.css';

// Tokyo Night, matching the Prism theme the rest of the site uses.
const highlight = HighlightStyle.define([
  { tag: tags.keyword, color: 'var(--occ-syntax-keyword)' },
  { tag: [tags.string, tags.special(tags.string)], color: 'var(--occ-syntax-string)' },
  { tag: [tags.number, tags.bool, tags.null], color: 'var(--occ-syntax-number)' },
  { tag: tags.comment, color: 'var(--occ-muted)', fontStyle: 'italic' },
  { tag: [tags.function(tags.variableName), tags.propertyName], color: 'var(--occ-syntax-fn)' },
  { tag: [tags.definition(tags.variableName), tags.className], color: 'var(--occ-ink)' },
  { tag: tags.operator, color: 'var(--occ-muted)' },
]);

const theme = EditorView.theme({
  '&': { backgroundColor: 'transparent', color: 'var(--occ-ink)' },
  '.cm-content': {
    fontFamily: 'var(--ifm-font-family-monospace)',
    fontSize: 'var(--occ-mono-size)',
    padding: '0.6rem 0',
  },
  '.cm-line': { padding: '0 0.75rem' },
  '&.cm-focused': { outline: 'none' },
  '.cm-gutters': {
    backgroundColor: 'transparent',
    border: 'none',
    color: 'var(--occ-line-strong)',
    fontSize: '0.6875rem',
  },
  '.cm-activeLine': { backgroundColor: 'transparent' },
  '.cm-cursor': { borderLeftColor: 'var(--occ-accent)' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': {
    backgroundColor: 'var(--occ-accent-soft)',
  },
});

export interface CellApi {
  focus(): void;
}

interface CellProps {
  notebook: Notebook;
  source: string;
  note?: string;
  autoFocus?: boolean;
  onChange(source: string): void;
  onRemove(): void;
  /** Cmd/Ctrl+Enter: run this cell, then open a fresh one below it. */
  onRunAndAdvance(): void;
  /** Shift+Enter: run this cell, then focus the next one if there is one. */
  onRunAndMoveNext(): void;
  registerApi(api: CellApi | null): void;
}

export default function Cell({
  notebook,
  source,
  note,
  autoFocus,
  onChange,
  onRemove,
  onRunAndAdvance,
  onRunAndMoveNext,
  registerApi,
}: CellProps): React.ReactElement {
  const editorHost = useRef<HTMLDivElement | null>(null);
  const outputHost = useRef<HTMLDivElement | null>(null);
  const handle = useRef<CellHandle | null>(null);
  const latest = useRef(source);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [geometry, setGeometry] = useState<string | null>(null);
  const view = useRef<EditorView | null>(null);
  const advance = useRef(onRunAndAdvance);
  advance.current = onRunAndAdvance;
  const moveNext = useRef(onRunAndMoveNext);
  moveNext.current = onRunAndMoveNext;

  // The runtime re-runs dependents itself, so a cell only needs redefining
  // when its own source changes — on ⇧↵ or when focus leaves it.
  useEffect(() => {
    if (!outputHost.current) return undefined;
    const cell = notebook.cell(outputHost.current, setError, setGeometry);
    handle.current = cell;
    cell.update(source);
    return () => {
      cell.dispose();
      handle.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notebook]);

  useEffect(() => {
    if (!editorHost.current) return undefined;

    const commit = () => {
      handle.current?.update(latest.current);
      onChange(latest.current);
      setDirty(false);
    };

    const editorView = new EditorView({
      state: EditorState.create({
        doc: source,
        extensions: [
          lineNumbers(),
          history(),
          bracketMatching(),
          javascript(),
          // Completions come from the live scope — the resolved OCC module and
          // every named cell — so `Module.AOBasis.` offers real methods rather
          // than a hand-maintained list.
          autocompletion({
            override: [scopeCompletionSource(notebook.scope), localCompletionSource],
            icons: false,
          }),
          syntaxHighlighting(highlight),
          theme,
          keymap.of([
            // Tab accepts a completion when the popup is open, and indents
            // otherwise, so it has to come before indentWithTab.
            { key: 'Tab', run: acceptCompletion },
            ...completionKeymap,
            {
              // Enter is a newline; running and adding a cell are separate.
              key: 'Shift-Enter',
              run: () => {
                commit();
                moveNext.current();
                return true;
              },
            },
            {
              key: 'Mod-Enter',
              run: () => {
                commit();
                advance.current();
                return true;
              },
            },
            indentWithTab,
            ...defaultKeymap,
            ...historyKeymap,
          ]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              latest.current = update.state.doc.toString();
              setDirty(true);
            }
          }),
          EditorView.domEventHandlers({
            blur: () => {
              if (latest.current !== source) commit();
              return false;
            },
          }),
        ],
      }),
      parent: editorHost.current,
    });
    view.current = editorView;
    registerApi({ focus: () => editorView.focus() });
    if (autoFocus) editorView.focus();

    return () => {
      registerApi(null);
      view.current = null;
      editorView.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section className={styles.cell}>
      {note && <p className={styles.note}>{note}</p>}
      <div className={styles.editorRow}>
        <div className={styles.editor} ref={editorHost} />
        <div className={styles.cellActions}>
          {dirty && <span className={styles.dirty} title="Not run yet — ⇧↵ to run" />}
          <button type="button" className={styles.remove} onClick={onRemove} title="Remove cell">
            ×
          </button>
        </div>
      </div>
      {error && <p className={styles.error}>{error}</p>}
      <div className={styles.output} ref={outputHost} />
      {geometry && (
        <div className={styles.viewer}>
          <MolView xyz={geometry} representation="ball+stick" height={260} />
        </div>
      )}
    </section>
  );
}
