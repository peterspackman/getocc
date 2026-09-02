// Wraps the Observable runtime so the notebook component only has to hand it a
// cell's source and a DOM node to render into. The runtime owns the dependency
// graph: redefining one cell re-runs whatever referenced it.

import { Runtime } from '@observablehq/runtime';
import { Library } from '@observablehq/stdlib';
import { Inspector } from '@observablehq/inspector';
import { compile } from './compile';

export interface CellHandle {
  /** Re-parse and redefine this cell; dependents re-run on their own. */
  update(source: string): void;
  /** Remove the cell's variables from the graph. */
  dispose(): void;
}

interface Variable {
  define(name: string | null, inputs: string[], definition: unknown): Variable;
  delete(): void;
}

interface ObservableModule {
  variable(observer?: unknown): Variable;
}

export class Notebook {
  private runtime: Runtime;

  private module: ObservableModule;

  private library: Library;

  /**
   * Live view of what a cell can refer to, for editor completions: the
   * builtins once their promises settle, plus every named cell's current
   * value. scopeCompletionSource reads it at completion time, so mutating it
   * in place is enough.
   */
  readonly scope: Record<string, unknown> = {};

  constructor(builtins: Record<string, unknown> = {}) {
    this.library = new Library();
    // Builtins are resolved lazily by the runtime, so a promise here (the OCC
    // module, say) just means dependent cells wait for it.
    this.runtime = new Runtime({ ...this.library, ...builtins });
    this.module = this.runtime.module() as ObservableModule;

    Object.assign(this.scope, this.library);
    for (const [name, value] of Object.entries(builtins)) {
      Promise.resolve(value)
        .then((resolved) => {
          this.scope[name] = resolved;
        })
        .catch(() => {
          // A builtin that fails to load simply isn't offered.
        });
    }
  }

  /**
   * Geometry for a cell whose value is a molecule, so the page can draw it.
   * Duck-typing isn't enough here — AOBasis also has atoms() and size() — so
   * this goes by the binding's class name.
   */
  private geometryOf(value: unknown): string | null {
    if (!value || typeof value !== 'object') return null;
    if ((value as object).constructor?.name !== 'Molecule') return null;
    const module = this.scope.Module as { moleculeToXYZ?(molecule: unknown): string } | undefined;
    try {
      return module?.moleculeToXYZ?.(value) ?? null;
    } catch {
      return null;
    }
  }

  /**
   * Adds a cell. `into` receives the rendered value, `onError` is called with
   * anything the cell throws, and `onGeometry` with XYZ whenever the cell's
   * value is a molecule.
   */
  cell(
    into: HTMLElement,
    onError?: (message: string | null) => void,
    onGeometry?: (xyz: string | null) => void,
  ): CellHandle {
    const inspector = new Inspector(into);
    // Tracked so a cell's value can be published into the completion scope.
    let cellName: string | null = null;
    const observer = {
      pending: () => {
        onError?.(null);
        inspector.pending();
      },
      fulfilled: (value: unknown) => {
        if (cellName) this.scope[cellName] = value;
        onError?.(null);
        onGeometry?.(this.geometryOf(value));
        inspector.fulfilled(value);
      },
      rejected: (error: unknown) => {
        onError?.((error as Error)?.message ?? String(error));
        onGeometry?.(null);
        inspector.rejected(error);
      },
    };

    // One variable per cell, redefined in place. Deleting and re-creating it
    // instead would leave the dying variable holding this same observer, and
    // its last notification — undefined — could land after the new variable's
    // value, blanking the output while dependents still saw the right thing.
    let main: Variable | null = null;
    let shadow: Variable | null = null;

    const clear = () => {
      main?.delete();
      shadow?.delete();
      main = null;
      shadow = null;
    };

    return {
      update: (source: string) => {
        if (!source.trim()) {
          clear();
          into.replaceChildren();
          onError?.(null);
          onGeometry?.(null);
          return;
        }

        let compiled;
        try {
          compiled = compile(source);
        } catch (error) {
          onError?.((error as Error).message);
          return;
        }

        const { name, view, inputs, definition } = compiled;
        if (cellName && cellName !== name) delete this.scope[cellName];
        cellName = name;

        if (!main) main = this.module.variable(observer);

        if (view && name) {
          // `viewof x` defines the view itself, then x as the view's value.
          main.define(`viewof ${name}`, inputs, definition);
          if (!shadow) shadow = this.module.variable();
          shadow.define(name, [`viewof ${name}`], (element: unknown) =>
            this.library.Generators.input(element),
          );
        } else {
          shadow?.delete();
          shadow = null;
          main.define(name, inputs, definition);
        }
      },
      dispose: clear,
    };
  }

  dispose(): void {
    this.runtime.dispose();
  }
}
