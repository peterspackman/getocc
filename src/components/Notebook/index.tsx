import React, { useEffect, useMemo, useRef, useState } from 'react';
import BrowserOnly from '@docusaurus/BrowserOnly';
import { Notebook as NotebookRuntime } from '@site/src/lib/notebook/runtime';
import { useSharedArrayBufferSupport } from '../SharedArrayBufferStatus';
import { CellButton } from '../Cell';
import Cell, { type CellApi } from './Cell';
import { DEFAULT_CELLS, type CellSource } from './defaultCells';
import styles from './styles.module.css';


/**
 * The occjs API, exposed to cells as builtins. The module is a promise, which
 * the runtime resolves before any cell that mentions it runs — so a notebook
 * referring to `Module` simply waits for the download the first time.
 */
function occBuiltins(): Record<string, unknown> {
  // webpackIgnore keeps the bundler away from the Emscripten glue; these files
  // are copied into static/dist by `bun run copy-wasm`.
  type OccApi = Record<string, (...args: never[]) => unknown> & {
    loadOCC(options: Record<string, unknown>): Promise<unknown>;
  };
  // The path is resolved by the browser at runtime, not by the bundler, so it
  // has no types to import.
  const load = new Function(
    'return import(/* webpackIgnore: true */ "/dist/index.browser.js")',
  ) as () => Promise<OccApi>;
  const occ = load();
  // occjs.wasm ships gzipped (see static/wasm-gz.js); Emscripten takes the
  // inflated bytes as wasmBinary.
  const wasmBinary = (
    new Function('return import(/* webpackIgnore: true */ "/wasm-gz.js")') as () => Promise<{
      fetchGzippedWasm(url: string): Promise<ArrayBuffer>;
    }>
  )().then((gz) => gz.fetchGzippedWasm('/dist/occjs.wasm.gz'));

  const modulePromise = Promise.all([occ, wasmBinary]).then(([api, bytes]) =>
    api.loadOCC({ dataPath: '/dist/occjs.data', env: { wasmBinary: bytes } }),
  );

  // occjs keeps the first loadOCC() and ignores the options of any later call,
  // and its helpers call loadOCC() with none. So nothing reaches the cells until
  // the module above, with its wasmBinary, has loaded.
  const ready = modulePromise.then(() => occ);

  // Named helpers resolve through the same import, so cells can call
  // moleculeFromXYZ(...) without reaching for the namespace.
  const helper = (name: string) =>
    ready.then((api) => (...args: never[]) => api[name](...args));

  return {
    Inputs: import('@observablehq/inputs'),
    Module: modulePromise,
    occ: ready,
    moleculeFromXYZ: helper('moleculeFromXYZ'),
    createMolecule: helper('createMolecule'),
    quickCalculation: helper('quickCalculation'),
    loadBasisSet: helper('loadBasisSet'),
    calculateDMA: helper('calculateDMA'),
    BasisSets: ready.then((api) => api.BasisSets),
    Elements: ready.then((api) => api.Elements),
  };
}

function NotebookContent(): React.ReactElement {
  const [cells, setCells] = useState<CellSource[]>(DEFAULT_CELLS);
  const [focusId, setFocusId] = useState<string | null>(null);
  const nextId = useRef(0);
  const apis = useRef(new Map<string, CellApi>());
  const support = useSharedArrayBufferSupport();
  const unsupported = support !== null && !support.isSupported;

  const notebook = useMemo(() => new NotebookRuntime(occBuiltins()), []);
  useEffect(() => () => notebook.dispose(), [notebook]);

  /** Adds an empty cell after `afterId` (or at the end) and focuses it. */
  const addCell = (afterId?: string) => {
    nextId.current += 1;
    const id = `cell-${nextId.current}`;
    setCells((current) => {
      const at = afterId ? current.findIndex((cell) => cell.id === afterId) : -1;
      const next = [...current];
      next.splice(at === -1 ? current.length : at + 1, 0, { id, source: '' });
      return next;
    });
    setFocusId(id);
  };

  // Focus lands on a cell once it has mounted and registered its editor.
  useEffect(() => {
    if (!focusId) return;
    apis.current.get(focusId)?.focus();
    setFocusId(null);
  }, [focusId, cells]);

  return (
    <div className={styles.notebook}>
      {unsupported && (
        <p className={styles.unsupported}>
          This browser doesn&apos;t provide SharedArrayBuffer, so the OCC module can&apos;t load.
          Cells that don&apos;t touch it still run.
        </p>
      )}

      {cells.map((cell) => (
        <Cell
          key={cell.id}
          notebook={notebook}
          source={cell.source}
          note={cell.note}
          onChange={(source) =>
            setCells((current) =>
              current.map((item) => (item.id === cell.id ? { ...item, source } : item)),
            )
          }
          onRemove={() => setCells((current) => current.filter((item) => item.id !== cell.id))}
          autoFocus={focusId === cell.id}
          onRunAndAdvance={() => addCell(cell.id)}
          onRunAndMoveNext={() => {
            const at = cells.findIndex((item) => item.id === cell.id);
            const next = cells[at + 1];
            if (next) apis.current.get(next.id)?.focus();
          }}
          registerApi={(api) => {
            if (api) apis.current.set(cell.id, api);
            else apis.current.delete(cell.id);
          }}
        />
      ))}

      <div className={styles.footer}>
        <CellButton onClick={() => addCell()}>Add a cell</CellButton>
        <span className={styles.hint}>
          <kbd>↵</kbd> newline · <kbd>⇧↵</kbd> run and go to the next cell · <kbd>⌘↵</kbd> run and
          add a cell. Name a cell{' '}
          <code>x = …</code> and anything mentioning <code>x</code> re-runs when it changes.
        </span>
      </div>
    </div>
  );
}

// Client-only: the runtime, the editors and the WASM module all need a browser
export default function Notebook(): React.ReactElement {
  return <BrowserOnly>{() => <NotebookContent />}</BrowserOnly>;
}
