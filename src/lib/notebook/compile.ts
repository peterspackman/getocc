// Turns one Observable cell source into something the runtime can define.
//
// The parser gives us the cell's name, its references and the span of its body;
// the rest is deciding which Function constructor to build it with. Observable's
// own compiler does more than this (imports, file attachments), but named cells,
// anonymous cells, blocks, async, generators and `viewof` cover what a notebook
// about running calculations needs.

import { parseCell } from '@observablehq/parser';

export interface Compiled {
  /** Cell name, or null when the cell is anonymous. */
  name: string | null;
  /** True for `viewof name = …`, which defines both the view and its value. */
  view: boolean;
  /** Names this cell depends on, as the runtime spells them. */
  inputs: string[];
  definition: (...args: unknown[]) => unknown;
}

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as FunctionConstructor;
const GeneratorFunction = Object.getPrototypeOf(function* () {}).constructor as FunctionConstructor;
const AsyncGeneratorFunction = Object.getPrototypeOf(
  async function* () {},
).constructor as FunctionConstructor;

interface ParsedId {
  type?: string;
  name?: string;
  id?: { name: string };
}

/** Runtime names a view reference as "viewof x"; plain ones are just "x". */
function referenceName(reference: ParsedId): string {
  if (reference.type === 'ViewExpression' && reference.id) return `viewof ${reference.id.name}`;
  if (reference.type === 'MutableExpression' && reference.id) return `mutable ${reference.id.name}`;
  return reference.name ?? '';
}

export function compile(source: string): Compiled {
  const cell = parseCell(source) as {
    id?: ParsedId | null;
    body: { type: string; start: number; end: number };
    references?: ParsedId[];
    async?: boolean;
    generator?: boolean;
  };

  const body = source.slice(cell.body.start, cell.body.end);
  const isBlock = cell.body.type === 'BlockStatement';

  // A block cell is already statements; an expression cell needs returning.
  const code = isBlock ? body.slice(1, -1) : `return (\n${body}\n);`;

  const inputs = (cell.references ?? []).map(referenceName).filter(Boolean);

  const Ctor = cell.async
    ? cell.generator
      ? AsyncGeneratorFunction
      : AsyncFunction
    : cell.generator
      ? GeneratorFunction
      : Function;

  const definition = new Ctor(...inputs, code) as (...args: unknown[]) => unknown;

  const id = cell.id ?? null;
  const view = id?.type === 'ViewExpression';
  const name = view ? (id?.id?.name ?? null) : (id?.name ?? null);

  return { name, view, inputs, definition };
}
