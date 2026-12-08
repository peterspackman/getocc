// Run with: bun test src/components/Terminal
import { describe, expect, test } from 'bun:test';
import { ParseError, tokenize, wordText } from './tokenize';
import { expandWord } from './expand';

const argv = (line) => tokenize(line)[0].stages[0].argv.map(wordText);

describe('tokenize', () => {
  test('keeps quoted spaces inside one argument', () => {
    expect(argv(`echo "a b" 'c d' e\\ f`)).toEqual(['echo', 'a b', 'c d', 'e f']);
  });

  test('splits pipes into stages', () => {
    expect(tokenize('cat x | grep y | wc -l')[0].stages).toHaveLength(3);
  });

  test('reads 2>&1 as merging stderr into stdout', () => {
    expect(tokenize('occ scf x > log 2>&1')[0].stages[0].stderr).toBe('stdout');
  });

  test('treats 2> as a stderr redirect, not an argument', () => {
    const stage = tokenize('ls nope 2> err')[0].stages[0];
    expect([stage.argv.map(wordText), wordText(stage.stderr.path)]).toEqual([['ls', 'nope'], 'err']);
  });

  test('keeps a lone 2 as an argument', () => {
    expect(argv('head -n 2 > out')).toEqual(['head', '-n', '2']);
  });

  test('chains with && || and ;', () => {
    expect(tokenize('a && b || c ; d').map((p) => p.next)).toEqual(['&&', '||', ';', null]);
  });

  test('ignores comments', () => {
    expect(argv('ls # list')).toEqual(['ls']);
  });

  test('rejects a dangling &&', () => {
    expect(() => tokenize('ls &&')).toThrow(ParseError);
  });

  test('rejects command substitution', () => {
    expect(() => tokenize('echo $(ls)')).toThrow(ParseError);
  });
});

const files = {
  '/': ['water.xyz', 'urea.cif', 'out/', '.hidden'],
  '/out': ['a.log', 'b.log'],
};
const ctx = {
  env: { HOME: '/', NAME: 'water', DIR: 'out' },
  status: 3,
  cwd: '/',
  list: (dir) => files[dir] ?? [],
};
const expand = (line) => tokenize(line)[0].stages[0].argv.slice(1).flatMap((w) => expandWord(w, ctx));

describe('expand', () => {
  test('substitutes variables', () => {
    expect(expand('echo $NAME.xyz ${NAME}')).toEqual(['water.xyz', 'water']);
  });

  test('substitutes variables inside double quotes only', () => {
    expect(expand(`echo "$NAME" '$NAME'`)).toEqual(['water', '$NAME']);
  });

  test('expands $? to the last status', () => {
    expect(expand('echo $?')).toEqual(['3']);
  });

  test('uses ${VAR:-default} when unset', () => {
    expect(expand('echo ${NOPE:-fallback}')).toEqual(['fallback']);
  });

  test('globs in the working directory, sorted, skipping dotfiles', () => {
    expect(expand('ls *')).toEqual(['out', 'urea.cif', 'water.xyz']);
  });

  test('globs through directories', () => {
    expect(expand('ls out/*.log')).toEqual(['out/a.log', 'out/b.log']);
  });

  test('globs after a variable', () => {
    expect(expand('ls $DIR/*.log')).toEqual(['out/a.log', 'out/b.log']);
  });

  test('leaves an unmatched pattern as written', () => {
    expect(expand('ls *.cube')).toEqual(['*.cube']);
  });

  test('does not glob quoted wildcards', () => {
    expect(expand(`ls "*.xyz"`)).toEqual(['*.xyz']);
  });

  test('expands ~ to HOME', () => {
    expect(expand('ls ~ ~/water.xyz')).toEqual(['/', '/water.xyz']);
  });
});
