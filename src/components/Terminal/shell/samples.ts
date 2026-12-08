// The files a fresh terminal starts with: the same inputs the CLI reference
// pages use, so commands copied from the docs work here unchanged.

import { urea, water } from '@site/docs/cli/_inputs';

export const SAMPLE_FILES: Record<string, string> = {
  'water.xyz': water + '\n',
  'urea.cif': urea + '\n',
};
