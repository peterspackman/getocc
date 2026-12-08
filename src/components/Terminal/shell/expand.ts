// Word expansion, in the order a shell does it: ~ and $variables, then
// globbing. Unlike bash, an unquoted $VAR is not split on whitespace (zsh's
// behaviour), which saves everyone from a class of surprises.

import type { Word } from './tokenize';

export interface ExpandContext {
  env: Record<string, string>;
  /** Exit status of the last command, for $?. */
  status: number;
  cwd: string;
  /** Entries in an absolute directory; directory names end in '/'. */
  list(dir: string): string[];
}

const NAME = /^[A-Za-z_][A-Za-z0-9_]*/;

/**
 * Expands $NAME, ${NAME}, ${NAME:-default} and $? in a piece of text.
 * `literal` marks the characters that were typed rather than substituted.
 */
function expandVariables(
  text: string,
  ctx: ExpandContext,
  inDoubleQuotes: boolean,
): { out: string; literal: boolean[] } {
  let out = '';
  const literal: boolean[] = [];
  const typed = (value: string) => {
    out += value;
    literal.push(...Array(value.length).fill(true));
  };
  const substituted = (value: string) => {
    out += value;
    literal.push(...Array(value.length).fill(false));
  };

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    if (char === '\\' && inDoubleQuotes && '$"\\`'.includes(text[i + 1] ?? '')) {
      typed(text[++i]);
      continue;
    }
    if (char !== '$') {
      typed(char);
      continue;
    }

    const rest = text.slice(i + 1);
    if (rest[0] === '?') {
      substituted(String(ctx.status));
      i += 1;
      continue;
    }
    if (rest[0] === '{') {
      const close = rest.indexOf('}');
      if (close === -1) {
        typed(char);
        continue;
      }
      const inner = rest.slice(1, close);
      const fallback = inner.indexOf(':-');
      const name = fallback === -1 ? inner : inner.slice(0, fallback);
      const value = ctx.env[name];
      substituted(value || (fallback === -1 ? '' : inner.slice(fallback + 2)));
      i += close + 1;
      continue;
    }
    const match = NAME.exec(rest);
    if (!match) {
      typed(char);
      continue;
    }
    substituted(ctx.env[match[0]] ?? '');
    i += match[0].length;
  }
  return { out, literal };
}

/** A glob segment as a regex; `active` marks characters that may be wildcards. */
function segmentRegex(segment: string, active: boolean[]): RegExp {
  let source = '';
  for (let i = 0; i < segment.length; i++) {
    const char = segment[i];
    if (active[i] && char === '*') source += '[^/]*';
    else if (active[i] && char === '?') source += '[^/]';
    else if (active[i] && char === '[') {
      const close = segment.indexOf(']', i + 2);
      if (close === -1) {
        source += '\\[';
        continue;
      }
      let body = segment.slice(i + 1, close);
      if (body.startsWith('!')) body = '^' + body.slice(1);
      source += '[' + body.replace(/\\/g, '\\\\') + ']';
      i = close;
    } else source += char.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp('^' + source + '$');
}

function hasWildcard(text: string, active: boolean[]): boolean {
  for (let i = 0; i < text.length; i++) {
    if (active[i] && (text[i] === '*' || text[i] === '?' || text[i] === '[')) return true;
  }
  return false;
}

/** Matches a pattern against the filesystem, segment by segment. */
function glob(pattern: string, active: boolean[], ctx: ExpandContext): string[] {
  const absolute = pattern.startsWith('/');
  const segments: { text: string; active: boolean[] }[] = [];
  let start = 0;
  for (let i = 0; i <= pattern.length; i++) {
    if (i === pattern.length || pattern[i] === '/') {
      if (i > start) segments.push({ text: pattern.slice(start, i), active: active.slice(start, i) });
      start = i + 1;
    }
  }

  // Each candidate is [path as the user will see it, absolute directory].
  let candidates: [string, string][] = [[absolute ? '/' : '', absolute ? '/' : ctx.cwd]];
  for (const [index, segment] of segments.entries()) {
    const last = index === segments.length - 1;
    const next: [string, string][] = [];
    for (const [shown, dir] of candidates) {
      const join = (name: string) => (shown === '' || shown.endsWith('/') ? shown + name : `${shown}/${name}`);
      const childDir = (name: string) => (dir === '/' ? '/' + name : `${dir}/${name}`);

      if (!hasWildcard(segment.text, segment.active)) {
        const entries = ctx.list(dir);
        const isDir = entries.includes(segment.text + '/');
        if (segment.text === '.' || segment.text === '..' || isDir || (last && entries.includes(segment.text))) {
          next.push([join(segment.text), childDir(segment.text)]);
        }
        continue;
      }

      const regex = segmentRegex(segment.text, segment.active);
      for (const entry of ctx.list(dir)) {
        const isDir = entry.endsWith('/');
        const name = isDir ? entry.slice(0, -1) : entry;
        if (name.startsWith('.') && !segment.text.startsWith('.')) continue;
        if (!last && !isDir) continue;
        if (regex.test(name)) next.push([join(name), childDir(name)]);
      }
    }
    candidates = next;
  }

  const trailingSlash = pattern.endsWith('/');
  return candidates.map(([shown]) => (trailingSlash ? shown + '/' : shown)).sort();
}

/** Expands one word into zero or more arguments. */
export function expandWord(word: Word, ctx: ExpandContext): string[] {
  let text = '';
  const active: boolean[] = [];

  for (const [index, part] of word.entries()) {
    let piece = part.text;
    if (part.quote === 'single') {
      text += piece;
      active.push(...Array(piece.length).fill(false));
      continue;
    }

    if (part.quote === 'none' && index === 0 && (piece === '~' || piece.startsWith('~/'))) {
      const home = ctx.env.HOME || '/';
      piece = (home === '/' && piece.startsWith('~/') ? '' : home) + piece.slice(1);
    }

    const { out, literal } = expandVariables(piece, ctx, part.quote === 'double');
    text += out;
    // Only wildcards typed unquoted glob; ones that came from a variable
    // would in bash, but that's rarely what anyone means.
    active.push(...literal.map((typed) => typed && part.quote === 'none'));
  }

  if (hasWildcard(text, active)) {
    const matches = glob(text, active, ctx);
    // No match: the pattern is passed on as written, as bash does.
    if (matches.length > 0) return matches;
  }
  return [text];
}

export function expandWords(words: Word[], ctx: ExpandContext): string[] {
  return words.flatMap((word) => expandWord(word, ctx));
}
