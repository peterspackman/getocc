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

  constructor(builtins: Record<string, unknown> = {}) {
    this.library = new Library();
    // Builtins are resolved lazily by the runtime, so a promise here (the OCC
    // module, say) just means dependent cells wait for it.
    this.runtime = new Runtime({ ...this.library, ...builtins });
    this.module = this.runtime.module() as ObservableModule;
  }

  /**
   * Adds a cell. `into` receives the rendered value, `onError` is called with
   * anything the cell throws so the UI can show it next to the source.
   */
  cell(into: HTMLElement, onError?: (message: string | null) => void): CellHandle {
    const inspector = new Inspector(into);
    const observer = {
      pending: () => {
        onError?.(null);
        inspector.pending();
      },
      fulfilled: (value: unknown) => {
        onError?.(null);
        inspector.fulfilled(value);
      },
      rejected: (error: unknown) => {
        onError?.((error as Error)?.message ?? String(error));
        inspector.rejected(error);
      },
    };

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
        clear();

        if (!source.trim()) {
          into.replaceChildren();
          onError?.(null);
          return;
        }

        let compiled;
        try {
          compiled = compile(source);
        } catch (error) {
          into.replaceChildren();
          onError?.((error as Error).message);
          return;
        }

        const { name, view, inputs, definition } = compiled;

        if (view && name) {
          // `viewof x` defines the view itself, then x as the view's value.
          main = this.module.variable(observer).define(`viewof ${name}`, inputs, definition);
          shadow = this.module
            .variable()
            .define(name, [`viewof ${name}`], (element: unknown) =>
              this.library.Generators.input(element),
            );
        } else {
          main = this.module.variable(observer).define(name, inputs, definition);
        }
      },
      dispose: clear,
    };
  }

  dispose(): void {
    this.runtime.dispose();
  }
}
