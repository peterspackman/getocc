// Run with: bun test plugins/occ-api
import { describe, expect, test } from 'bun:test';
import { join } from 'node:path';
import { extractApi } from '../extract';
import { parseModel, serializeModel } from '../serialize';

const fixtures = join(import.meta.dir, 'fixtures/xml');

describe('serializeModel', () => {
  test('same input, same bytes', () => {
    expect(serializeModel(extractApi(fixtures, '0.10.0'))).toBe(serializeModel(extractApi(fixtures, '0.10.0')));
  });

  test('compounds are sorted, one per line', () => {
    const lines = serializeModel(extractApi(fixtures, '0.10.0')).trimEnd().split('\n');
    expect(lines[0]).toBe('{"version":"0.10.0","compounds":{');
    expect(lines.slice(1, -1).map((l) => JSON.parse(`{${l.replace(/,$/, '')}}`)).map((o) => Object.keys(o)[0])).toEqual([
      'occ/core',
      'occ/core/Element',
      'occ/core/Grid',
      'occ/qm/Wavefunction',
    ]);
    expect(lines[lines.length - 1]).toBe('}}');
  });

  test('round-trips', () => {
    const model = extractApi(fixtures, '0.10.0');
    expect(parseModel(serializeModel(model))).toEqual(model);
  });
});
