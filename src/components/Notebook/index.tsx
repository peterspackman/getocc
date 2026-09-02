import React, { useEffect, useMemo, useRef, useState } from 'react';
import BrowserOnly from '@docusaurus/BrowserOnly';
import { Notebook as NotebookRuntime } from '@site/src/lib/notebook/runtime';
import { useSharedArrayBufferSupport } from '../SharedArrayBufferStatus';
import { CellButton } from '../Cell';
import Cell from './Cell';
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
    loadOCC(options: Record<string, string>): Promise<unknown>;
  };
  // The path is resolved by the browser at runtime, not by the bundler, so it
  // has no types to import.
  const load = new Function(
    'return import(/* webpackIgnore: true */ "/dist/index.browser.js")',
  ) as () => Promise<OccApi>;
  const occ = load();

  const modulePromise = occ.then((api) =>
    api.loadOCC({ wasmPath: '/dist/occjs.wasm', dataPath: '/dist/occjs.data' }),
  );

  // Named helpers resolve through the same import, so cells can call
  // moleculeFromXYZ(...) without reaching for the namespace.
  const helper = (name: string) =>
    occ.then((api) => (...args: never[]) => api[name](...args));

  return {
    Module: modulePromise,
    occ,
    moleculeFromXYZ: helper('moleculeFromXYZ'),
    createMolecule: helper('createMolecule'),
    quickCalculation: helper('quickCalculation'),
    loadBasisSet: helper('loadBasisSet'),
    calculateDMA: helper('calculateDMA'),
    BasisSets: occ.then((api) => api.BasisSets),
    Elements: occ.then((api) => api.Elements),
  };
}

function NotebookContent(): React.ReactElement {
  const [cells, setCells] = useState<CellSource[]>(DEFAULT_CELLS);
  const nextId = useRef(0);
  const support = useSharedArrayBufferSupport();
  const unsupported = support !== null && !support.isSupported;

  const notebook = useMemo(() => new NotebookRuntime(occBuiltins()), []);
  useEffect(() => () => notebook.dispose(), [notebook]);

  const addCell = () => {
    nextId.current += 1;
    setCells((current) => [...current, { id: `cell-${nextId.current}`, source: '' }]);
  };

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
        />
      ))}

      <div className={styles.footer}>
        <CellButton onClick={addCell}>Add a cell</CellButton>
        <span className={styles.hint}>
          ⌘↵ runs a cell. Name one <code>x = …</code> and any cell mentioning <code>x</code> re-runs
          when it changes.
        </span>
      </div>
    </div>
  );
}

// Client-only: the runtime, the editors and the WASM module all need a browser
export default function Notebook(): React.ReactElement {
  return <BrowserOnly>{() => <NotebookContent />}</BrowserOnly>;
}
