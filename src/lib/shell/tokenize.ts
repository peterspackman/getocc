// Splits a command line into pipelines. Supports quoting, backslash escapes,
// pipes, file redirection and the && / || / ; connectors — the shell syntax
// people actually reach for. Variables, globbing and subshells are out of scope.

export interface Redirect {
  path: string;
  append: boolean;
}

export interface Stage {
  argv: string[];
  stdin?: string;
  stdout?: Redirect;
  stderr?: Redirect;
}

export type Connector = '&&' | '||' | ';';

export interface Pipeline {
  stages: Stage[];
  /** How this pipeline connects to the next one, if there is one. */
  next: Connector | null;
}

export class ParseError extends Error {}

type Operator = '|' | '>' | '>>' | '2>' | '2>>' | '<' | '&&' | '||' | ';';
type Token = { text: string; quoted: boolean } | { operator: Operator };

function isOperator(token: Token): token is { operator: Operator } {
  return 'operator' in token;
}

function lex(line: string): Token[] {
  const tokens: Token[] = [];
  let current = '';
  let quoted = false;
  let started = false;

  const flush = () => {
    if (started) {
      tokens.push({ text: current, quoted });
      current = '';
      quoted = false;
      started = false;
    }
  };

  for (let i = 0; i < line.length; i++) {
    const char = line[i];

    if (char === '\\') {
      const next = line[++i];
      if (next === undefined) throw new ParseError('unexpected end of line after \\');
      current += next;
      started = true;
      continue;
    }

    if (char === "'" || char === '"') {
      const close = line.indexOf(char, i + 1);
      if (close === -1) throw new ParseError(`unmatched ${char}`);
      current += line.slice(i + 1, close);
      quoted = true;
      started = true;
      i = close;
      continue;
    }

    if (char === ' ' || char === '\t') {
      flush();
      continue;
    }

    if (char === '|' || char === '<' || char === '>' || char === '&' || char === ';') {
      // `2>` and `1>` name a file descriptor; the digit is part of the operator
      // rather than an argument.
      const fd = char === '>' && started && (current === '1' || current === '2') ? current : null;
      if (fd) {
        current = '';
        started = false;
      } else {
        flush();
      }

      const doubled = line[i + 1] === char;
      if (char === '>' && doubled) {
        tokens.push({ operator: fd === '2' ? '2>>' : '>>' });
        i++;
      } else if (char === '>') {
        tokens.push({ operator: fd === '2' ? '2>' : '>' });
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

    current += char;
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
      stage.argv.push(token.text);
      continue;
    }

    if (token.operator === '|') {
      endStage('|');
      continue;
    }

    if (token.operator === '&&' || token.operator === '||' || token.operator === ';') {
      endStage(token.operator);
      pipelines.push({ stages, next: token.operator });
      stages = [];
      continue;
    }

    const target = tokens[++i];
    if (target === undefined || isOperator(target)) {
      throw new ParseError(`missing file after ${token.operator}`);
    }
    if (token.operator === '<') {
      stage.stdin = target.text;
    } else if (token.operator === '2>' || token.operator === '2>>') {
      stage.stderr = { path: target.text, append: token.operator === '2>>' };
    } else {
      stage.stdout = { path: target.text, append: token.operator === '>>' };
    }
  }

  if (stage.argv.length > 0) {
    stages.push(stage);
  } else if (stages.length > 0) {
    throw new ParseError('missing command after |');
  }

  if (stages.length > 0) pipelines.push({ stages, next: null });

  // A trailing ';' is fine; a trailing && or || is not.
  const dangling = pipelines[pipelines.length - 1];
  if (dangling && dangling.next && dangling.next !== ';') {
    throw new ParseError(`missing command after ${dangling.next}`);
  }

  return pipelines;
}
