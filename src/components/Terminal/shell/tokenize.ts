// Parses a command line into pipelines of stages. Words keep track of how each
// piece was quoted, because that decides what expand.ts may do to it later:
// nothing inside '…', variables inside "…", variables, ~ and globs outside.
//
// Supported: quoting and backslash escapes, | > >> < 2> 2>> 2>&1 &>, && || ;,
// and # comments. Not supported: command substitution, here-docs, background
// jobs, control flow — they fail with a message rather than misbehaving.

export type QuoteKind = 'none' | 'single' | 'double';

export interface Part {
  text: string;
  quote: QuoteKind;
}

export type Word = Part[];

export interface Redirect {
  path: Word;
  append: boolean;
}

export interface Stage {
  argv: Word[];
  stdin?: Word;
  stdout?: Redirect;
  /** 'stdout' means 2>&1: errors go wherever stdout goes. */
  stderr?: Redirect | 'stdout';
}

export type Connector = '&&' | '||' | ';';

export interface Pipeline {
  stages: Stage[];
  /** How this pipeline connects to the next one, if there is one. */
  next: Connector | null;
}

export class ParseError extends Error {}

type Operator = '|' | '>' | '>>' | '2>' | '2>>' | '2>&1' | '&>' | '<' | '&&' | '||' | ';';
type Token = { word: Word } | { operator: Operator };

function isOperator(token: Token): token is { operator: Operator } {
  return 'operator' in token;
}

/** The plain text of a word, quotes removed and nothing expanded. */
export function wordText(word: Word): string {
  return word.map((part) => part.text).join('');
}

function lex(line: string): Token[] {
  const tokens: Token[] = [];
  let parts: Part[] = [];
  let plain = '';
  let started = false;

  const pushPlain = () => {
    if (plain) parts.push({ text: plain, quote: 'none' });
    plain = '';
  };
  const flush = () => {
    pushPlain();
    if (started) tokens.push({ word: parts });
    parts = [];
    started = false;
  };

  for (let i = 0; i < line.length; i++) {
    const char = line[i];

    if (char === '#' && !started) break;

    if (char === '\\') {
      const next = line[++i];
      if (next === undefined) throw new ParseError('unexpected end of line after \\');
      pushPlain();
      parts.push({ text: next, quote: 'single' });
      started = true;
      continue;
    }

    if (char === "'") {
      const close = line.indexOf("'", i + 1);
      if (close === -1) throw new ParseError("unmatched '");
      pushPlain();
      parts.push({ text: line.slice(i + 1, close), quote: 'single' });
      started = true;
      i = close;
      continue;
    }

    if (char === '"') {
      pushPlain();
      let text = '';
      let j = i + 1;
      for (; j < line.length && line[j] !== '"'; j++) {
        // Inside double quotes a backslash only escapes $ " \ and `.
        if (line[j] === '\\' && '$"\\`'.includes(line[j + 1] ?? '')) {
          text += line[j] + line[j + 1];
          j++;
        } else {
          text += line[j];
        }
      }
      if (j >= line.length) throw new ParseError('unmatched "');
      parts.push({ text, quote: 'double' });
      started = true;
      i = j;
      continue;
    }

    if (char === '`' || (char === '$' && line[i + 1] === '(')) {
      throw new ParseError('command substitution is not supported');
    }

    if (char === ' ' || char === '\t') {
      flush();
      continue;
    }

    if (char === '|' || char === '<' || char === '>' || char === '&' || char === ';') {
      // `2>` names a file descriptor; the digit belongs to the operator.
      const fd2 = char === '>' && parts.length === 0 && plain === '2';
      const fd1 = char === '>' && parts.length === 0 && plain === '1';
      if (fd2 || fd1) {
        plain = '';
        started = false;
      } else {
        flush();
      }

      const doubled = line[i + 1] === char;
      if (char === '>' && fd2 && line.startsWith('&1', i + 1)) {
        tokens.push({ operator: '2>&1' });
        i += 2;
      } else if (char === '>' && doubled) {
        tokens.push({ operator: fd2 ? '2>>' : '>>' });
        i++;
      } else if (char === '>') {
        tokens.push({ operator: fd2 ? '2>' : '>' });
      } else if (char === '&' && line[i + 1] === '>') {
        tokens.push({ operator: '&>' });
        i++;
      } else if (char === '|' && doubled) {
        tokens.push({ operator: '||' });
        i++;
      } else if (char === '&') {
        if (!doubled) throw new ParseError('background jobs (&) are not supported');
        tokens.push({ operator: '&&' });
        i++;
      } else {
        tokens.push({ operator: char as Operator });
      }
      continue;
    }

    plain += char;
    started = true;
  }

  flush();
  return tokens;
}

/** Throws ParseError on malformed input; the shell reports the message. */
export function tokenize(line: string): Pipeline[] {
  const tokens = lex(line);
  if (tokens.length === 0) return [];

  const pipelines: Pipeline[] = [];
  let stages: Stage[] = [];
  let stage: Stage = { argv: [] };

  const endStage = (what: string) => {
    if (stage.argv.length === 0) throw new ParseError(`missing command before ${what}`);
    stages.push(stage);
    stage = { argv: [] };
  };

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];

    if (!isOperator(token)) {
      stage.argv.push(token.word);
      continue;
    }

    switch (token.operator) {
      case '|':
        endStage('|');
        continue;
      case '&&':
      case '||':
      case ';':
        endStage(token.operator);
        pipelines.push({ stages, next: token.operator });
        stages = [];
        continue;
      case '2>&1':
        stage.stderr = 'stdout';
        continue;
      default:
        break;
    }

    const target = tokens[++i];
    if (target === undefined || isOperator(target)) {
      throw new ParseError(`missing file after ${token.operator}`);
    }
    const path = target.word;
    switch (token.operator) {
      case '<':
        stage.stdin = path;
        break;
      case '2>':
      case '2>>':
        stage.stderr = { path, append: token.operator === '2>>' };
        break;
      case '&>':
        stage.stdout = { path, append: false };
        stage.stderr = 'stdout';
        break;
      default:
        stage.stdout = { path, append: token.operator === '>>' };
    }
  }

  if (stage.argv.length > 0) {
    stages.push(stage);
  } else if (stages.length > 0) {
    throw new ParseError('missing command after |');
  } else if (stage.stdout || stage.stdin || stage.stderr) {
    throw new ParseError('missing command before redirection');
  }

  if (stages.length > 0) pipelines.push({ stages, next: null });

  // A trailing ';' is fine; a trailing && or || is not.
  const dangling = pipelines[pipelines.length - 1];
  if (dangling && dangling.next && dangling.next !== ';') {
    throw new ParseError(`missing command after ${dangling.next}`);
  }

  return pipelines;
}
