import React, { useEffect, useRef, useState } from 'react';
import BrowserOnly from '@docusaurus/BrowserOnly';
import clsx from 'clsx';
import { vfsManager } from '../InteractiveCommand/vfsManager';
import { Cell, CellHeader, CellTitle, CellActions, CellButton, CellFooter } from '../Cell';
import styles from './styles.module.css';

interface Preset {
  name: string;
  content: string;
}

interface EditableFileProps {
  /** Path in the shared filesystem, e.g. "input.xyz". */
  file: string;
  initialContent?: string;
  width?: number | string;
  height?: number | string;
  readonly?: boolean;
  presets?: Preset[];
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function normalise(path: string): string {
  return path.startsWith('/') ? path : '/' + path;
}

function EditableFileContent({
  file,
  initialContent = '',
  width = '100%',
  height = 300,
  readonly = false,
  presets = [],
}: EditableFileProps): React.ReactElement {
  const [content, setContent] = useState(initialContent);
  const [saved, setSaved] = useState(initialContent);
  const [notice, setNotice] = useState('');
  const [expanded, setExpanded] = useState(false);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const path = normalise(file);
  const dirty = content !== saved;

  // Load from the shared filesystem; seed it with the initial content otherwise
  useEffect(() => {
    const existing = vfsManager.getFile(path);
    if (existing) {
      const text = decoder.decode(existing);
      setContent(text);
      setSaved(text);
    } else if (initialContent) {
      setContent(initialContent);
      setSaved(initialContent);
      vfsManager.writeFile(path, encoder.encode(initialContent));
    }
  }, [path, initialContent]);

  useEffect(() => () => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
  }, []);

  const flash = (text: string) => {
    setNotice(text);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(''), 1800);
  };

  const write = (text: string, message: string) => {
    vfsManager.writeFile(path, encoder.encode(text));
    setContent(text);
    setSaved(text);
    flash(message);
  };

  const save = () => write(content, 'Saved');
  const discard = () => setContent(saved);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      flash('Copied');
    } catch {
      flash("Couldn't copy");
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && (e.key === 's' || e.key === 'Enter')) {
      e.preventDefault();
      if (!readonly && dirty) save();
    } else if (e.key === 'Escape' && expanded) {
      setExpanded(false);
    }
  };

  const editor = (className?: string, autoFocus = false) => (
    <textarea
      className={clsx(styles.editor, className)}
      value={content}
      onChange={(e) => setContent(e.target.value)}
      onKeyDown={onKeyDown}
      readOnly={readonly}
      spellCheck={false}
      autoFocus={autoFocus}
      aria-label={`Contents of ${file}`}
    />
  );

  const saveControls = !readonly && dirty && (
    <>
      <CellButton onClick={discard}>Discard</CellButton>
      <CellButton variant="primary" onClick={save} title="Save (⌘S / Ctrl+S)">
        Save
      </CellButton>
    </>
  );

  return (
    <Cell className={styles.cell} style={{ width, height }}>
      <CellHeader>
        <CellTitle mono>{file}</CellTitle>
        {presets.length > 0 && (
          <div className={styles.presets} role="group" aria-label="Load an example">
            {presets.map((preset) => (
              <button
                key={preset.name}
                type="button"
                className={clsx(styles.preset, content === preset.content && styles.presetActive)}
                onClick={() => write(preset.content, `Loaded ${preset.name}`)}
                title={`Load ${preset.name}`}
              >
                {preset.name}
              </button>
            ))}
          </div>
        )}
        <CellActions>
          {notice && <span className={styles.notice}>{notice}</span>}
          <CellButton onClick={() => setExpanded(true)} title="Open in a larger editor">
            Expand
          </CellButton>
          <CellButton onClick={copy} title="Copy the file contents">
            Copy
          </CellButton>
        </CellActions>
      </CellHeader>

      {editor()}

      {dirty && !readonly && (
        <CellFooter className={styles.footer}>
          <span className={styles.unsaved}>Unsaved changes</span>
          <CellActions>{saveControls}</CellActions>
        </CellFooter>
      )}

      {expanded && (
        <div className={styles.overlay} onClick={() => setExpanded(false)}>
          <Cell
            className={styles.modal}
            role="dialog"
            aria-modal="true"
            aria-label={`Editing ${file}`}
            onClick={(e) => e.stopPropagation()}
          >
            <CellHeader>
              <CellTitle mono>{file}</CellTitle>
              <CellActions>
                {notice && <span className={styles.notice}>{notice}</span>}
                {saveControls}
                <CellButton onClick={copy}>Copy</CellButton>
                <CellButton onClick={() => setExpanded(false)}>Close</CellButton>
              </CellActions>
            </CellHeader>
            {editor(styles.modalEditor, true)}
          </Cell>
        </div>
      )}
    </Cell>
  );
}

// Client-only: reads and writes the in-memory filesystem
export default function EditableFile(props: EditableFileProps): React.ReactElement {
  return (
    <BrowserOnly fallback={<div className={styles.loading} style={{ height: props.height ?? 300 }} />}>
      {() => <EditableFileContent {...props} />}
    </BrowserOnly>
  );
}
