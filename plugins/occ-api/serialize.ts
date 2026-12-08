// The model on disk: sorted, one compound per line, so the same input gives the same bytes
// and a change to one class is a one-line diff.

import type { ApiModel } from './model';

export function serializeModel(model: ApiModel): string {
  const ids = Object.keys(model.compounds).sort();
  const lines = ids.map((id, i) => `${JSON.stringify(id)}:${JSON.stringify(model.compounds[id])}${i < ids.length - 1 ? ',' : ''}`);
  return `{"version":${JSON.stringify(model.version)},"compounds":{\n${lines.join('\n')}\n}}\n`;
}

export function parseModel(text: string): ApiModel {
  return JSON.parse(text) as ApiModel;
}
