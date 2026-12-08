// A readline-style input line for xterm.js.
//
// Redraws are wrap-aware: the editor remembers which row of a wrapped line
// the cursor is on, so long commands (common on a phone) edit cleanly.
// Keys typed while a command runs are kept and replayed at the next prompt,
// and pasted text with newlines runs line by line, as in a real terminal.

export interface Completion {
  /** Full replacement words, e.g. 'water.xyz' or 'out/' for a directory. */
  candidates: string[];
}

export interface EditorHost {
  write(data: string): void;
  columns(): number;
  /** True when the terminal cursor is in column 0. */
  atLineStart(): boolean;
  submit(line: string): void;
  interrupt(): void;
  complete(before: string, word: string): Promise<Completion>;
  saveHistory(history: string[]): void;
}

const HISTORY_LIMIT = 500;
const ANSI = /\x1b\[[0-9;?]*[A-Za-z]/g;

function visibleLength(text: string): number {
  return [...text.replace(ANSI, '')].length;
}

function commonPrefix(values: string[]): string {
  let prefix = values[0];
  for (const value of values.slice(1)) {
    while (!value.startsWith(prefix)) prefix = prefix.slice(0, -1);
  }
  return prefix;
}

/** Backslash-escapes characters the shell would otherwise split or expand. */
function escapeWord(word: string): string {
  return word.replace(/([\s'"\\$&|;<>*?#()`])/g, '\\$1');
}

interface Search {
  query: string;
  /** Index into history of the current match, or -1 for none. */
  at: number;
  original: string;
}

export class LineEditor {
  private line = '';
  private cursor = 0;
  private cursorRow = 0;
  private promptText = '';
  private historyAt = -1;
  private draft = '';
  private enabled = true;
  private typeahead = '';
  private killed = '';
  private search: Search | null = null;

  constructor(
    private host: EditorHost,
    private prompt: () => string,
    private history: string[] = [],
  ) {}

  get entries(): string[] {
    return [...this.history];
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  /** Starts a fresh input line, then replays anything typed meanwhile. */
  writePrompt(): void {
    if (!this.host.atLineStart()) this.host.write('\x1b[7m%\x1b[0m\r\n');
    this.line = '';
    this.cursor = 0;
    this.cursorRow = 0;
    this.historyAt = -1;
    this.search = null;
    this.promptText = this.prompt();
    this.redraw();

    const pending = this.typeahead;
    this.typeahead = '';
    if (pending) this.handle(pending);
  }

  /** Clears the screen, keeping the line being edited. */
  clearScreen(): void {
    this.host.write('\x1b[H\x1b[2J');
    this.cursorRow = 0;
    this.redraw();
  }

  /** Feed xterm's onData here. */
  handle(data: string): void {
    if (!this.enabled) {
      if (data.includes('\x03')) {
        this.typeahead = '';
        this.host.interrupt();
      } else {
        this.typeahead += data;
      }
      return;
    }

    if (this.search) {
      this.handleSearch(data);
      return;
    }

    if (this.handleKey(data)) return;

    // Typed or pasted text, possibly several lines of it.
    let text = '';
    for (let i = 0; i < data.length; i++) {
      const char = data[i];
      if (char === '\r' || char === '\n') {
        if (char === '\n' && data[i - 1] === '\r') continue;
        if (text) this.insert(text);
        text = '';
        this.submit();
        const rest = data.slice(i + 1).replace(/^\n/, '');
        if (rest) this.handle(rest);
        return;
      }
      if (char >= ' ' && char !== '\x7f') text += char;
      else if (char === '\t') text += ' ';
    }
    if (text) this.insert(text);
  }

  /** Handles a single key; false if data isn't one. */
  private handleKey(data: string): boolean {
    switch (data) {
      case '\r':
        this.submit();
        return true;
      case '\x03': // Ctrl-C
        this.moveToEnd();
        this.host.write('^C\r\n');
        this.writePrompt();
        return true;
      case '\x7f':
      case '\b':
        if (this.cursor > 0) this.edit(this.line.slice(0, this.cursor - 1) + this.line.slice(this.cursor), this.cursor - 1);
        return true;
      case '\x1b[3~':
      case '\x04': // Ctrl-D: delete under the cursor
        if (this.cursor < this.line.length) this.edit(this.line.slice(0, this.cursor) + this.line.slice(this.cursor + 1), this.cursor);
        return true;
      case '\t':
        void this.completeWord();
        return true;
      case '\x1b[A':
      case '\x1bOA':
      case '\x10': // Ctrl-P
        this.recall(1);
        return true;
      case '\x1b[B':
      case '\x1bOB':
      case '\x0e': // Ctrl-N
        this.recall(-1);
        return true;
      case '\x1b[C':
      case '\x1bOC':
      case '\x06': // Ctrl-F
        this.edit(this.line, this.cursor + 1);
        return true;
      case '\x1b[D':
      case '\x1bOD':
      case '\x02': // Ctrl-B
        this.edit(this.line, this.cursor - 1);
        return true;
      case '\x1b[H':
      case '\x1bOH':
      case '\x1b[1~':
      case '\x01': // Ctrl-A
        this.edit(this.line, 0);
        return true;
      case '\x1b[F':
      case '\x1bOF':
      case '\x1b[4~':
      case '\x05': // Ctrl-E
        this.edit(this.line, this.line.length);
        return true;
      case '\x1bf':
      case '\x1b[1;5C':
      case '\x1b[1;3C':
        this.edit(this.line, this.wordEnd());
        return true;
      case '\x1bb':
      case '\x1b[1;5D':
      case '\x1b[1;3D':
        this.edit(this.line, this.wordStart());
        return true;
      case '\x15': // Ctrl-U
        this.kill(0, this.cursor);
        return true;
      case '\x0b': // Ctrl-K
        this.kill(this.cursor, this.line.length);
        return true;
      case '\x17': // Ctrl-W
      case '\x1b\x7f': // Alt-Backspace
        this.kill(this.wordStart(), this.cursor);
        return true;
      case '\x1bd': // Alt-D
        this.kill(this.cursor, this.wordEnd());
        return true;
      case '\x19': // Ctrl-Y
        if (this.killed) this.insert(this.killed);
        return true;
      case '\x0c': // Ctrl-L
        this.clearScreen();
        return true;
      case '\x12': // Ctrl-R
        this.search = { query: '', at: -1, original: this.line };
        this.redraw();
        return true;
      default:
        // Ignore other escape sequences (function keys and the like).
        return data.startsWith('\x1b');
    }
  }

  private handleSearch(data: string): void {
    const search = this.search!;
    if (data === '\x12') {
      search.at = this.findMatch(search.query, search.at - 1);
      if (search.at === -1) search.at = this.findMatch(search.query, this.history.length - 1);
      this.redraw();
      return;
    }
    if (data === '\x7f' || data === '\b') {
      search.query = search.query.slice(0, -1);
      search.at = this.findMatch(search.query, this.history.length - 1);
      this.redraw();
      return;
    }
    if (data === '\x03' || data === '\x07' || data === '\x1b') {
      // Ctrl-C, Ctrl-G or Esc: back to the line as it was.
      this.search = null;
      this.edit(search.original, search.original.length);
      return;
    }
    if (data.length === 1 && data >= ' ' && data !== '\x7f') {
      search.query += data;
      const from = search.at === -1 ? this.history.length - 1 : search.at;
      search.at = this.findMatch(search.query, from);
      this.redraw();
      return;
    }

    // Anything else accepts the match and is then handled as normal.
    const found = search.at === -1 ? search.original : this.history[search.at];
    this.search = null;
    this.line = found;
    this.cursor = found.length;
    this.redraw();
    this.handle(data);
  }

  private findMatch(query: string, from: number): number {
    if (!query) return -1;
    for (let i = from; i >= 0; i--) if (this.history[i].includes(query)) return i;
    return -1;
  }

  insert(text: string): void {
    this.edit(this.line.slice(0, this.cursor) + text + this.line.slice(this.cursor), this.cursor + text.length);
  }

  private edit(line: string, cursor: number): void {
    this.line = line;
    this.cursor = Math.max(0, Math.min(line.length, cursor));
    this.redraw();
  }

  private kill(from: number, to: number): void {
    if (to <= from) return;
    this.killed = this.line.slice(from, to);
    this.edit(this.line.slice(0, from) + this.line.slice(to), from);
  }

  private wordStart(): number {
    const before = this.line.slice(0, this.cursor);
    return before.replace(/[^\s/]*[\s/]*$/, '').length;
  }

  private wordEnd(): number {
    const match = /^[\s/]*[^\s/]*/.exec(this.line.slice(this.cursor));
    return this.cursor + (match ? match[0].length : 0);
  }

  private moveToEnd(): void {
    this.cursor = this.line.length;
    this.redraw();
  }

  private submit(): void {
    this.moveToEnd();
    this.host.write('\r\n');
    const line = this.line;
    this.line = '';
    this.cursor = 0;
    this.historyAt = -1;
    const trimmed = line.trim();
    if (trimmed && !line.startsWith(' ') && this.history[this.history.length - 1] !== trimmed) {
      this.history.push(trimmed);
      if (this.history.length > HISTORY_LIMIT) this.history.splice(0, this.history.length - HISTORY_LIMIT);
      this.host.saveHistory(this.history);
    }
    this.host.submit(trimmed);
  }

  private recall(direction: number): void {
    if (this.history.length === 0) return;
    if (this.historyAt === -1 && direction > 0) this.draft = this.line;

    const next = this.historyAt + direction;
    if (next < -1 || next >= this.history.length) return;

    this.historyAt = next;
    const line = next === -1 ? this.draft : this.history[this.history.length - 1 - next];
    this.edit(line, line.length);
  }

  private async completeWord(): Promise<void> {
    const before = this.line.slice(0, this.cursor);
    const match = /(?:\\.|[^\s])*$/.exec(before);
    const raw = match ? match[0] : '';
    const word = raw.replace(/\\(.)/g, '$1');

    const { candidates } = await this.host.complete(before.slice(0, before.length - raw.length), word);
    if (candidates.length === 0) {
      this.host.write('\x07');
      return;
    }

    const replace = (text: string) =>
      this.edit(this.line.slice(0, this.cursor - raw.length) + text + this.line.slice(this.cursor), this.cursor - raw.length + text.length);

    if (candidates.length === 1) {
      const only = candidates[0];
      replace(escapeWord(only) + (only.endsWith('/') ? '' : ' '));
      return;
    }

    const shared = commonPrefix(candidates);
    if (shared.length > word.length) {
      replace(escapeWord(shared));
      return;
    }

    // Ambiguous: list the options in columns under the line, as bash does.
    const names = candidates.map((c) => {
      const trimmed = c.endsWith('/') ? c.slice(0, -1) : c;
      return trimmed.slice(trimmed.lastIndexOf('/') + 1) + (c.endsWith('/') ? '/' : '');
    });
    const width = Math.max(...names.map((n) => n.length)) + 2;
    const perRow = Math.max(1, Math.floor(this.host.columns() / width));
    const rows: string[] = [];
    for (let i = 0; i < names.length; i += perRow) {
      rows.push(names.slice(i, i + perRow).map((n) => n.padEnd(width)).join('').trimEnd());
    }
    this.moveToEnd();
    this.host.write('\r\n' + rows.join('\r\n') + '\r\n');
    this.cursorRow = 0;
    const cursor = before.length;
    this.cursor = cursor;
    this.redraw();
  }

  /** Redraws prompt and line in place, however many rows they wrap over. */
  private redraw(): void {
    const cols = Math.max(1, this.host.columns());
    let prompt = this.promptText;
    let text = this.line;
    let cursorText = this.line.slice(0, this.cursor);

    if (this.search) {
      const found = this.search.at === -1 ? '' : this.history[this.search.at];
      const label = this.search.at === -1 && this.search.query ? 'failing reverse-i-search' : 'reverse-i-search';
      prompt = `\x1b[90m(${label})\x1b[0m'${this.search.query}': `;
      text = found;
      cursorText = '';
    }

    const promptLength = visibleLength(prompt);
    const total = promptLength + [...text].length;
    const target = this.search ? promptLength - 3 : promptLength + [...cursorText].length;

    let out = '';
    if (this.cursorRow > 0) out += `\x1b[${this.cursorRow}A`;
    out += '\r\x1b[J' + prompt + text;
    // Exactly filling the last row leaves xterm's cursor pending a wrap;
    // move it onto the next row so the arithmetic below holds.
    if (total > 0 && total % cols === 0) out += '\r\n';

    const endRow = Math.floor(total / cols);
    const targetRow = Math.floor(target / cols);
    const targetCol = target % cols;
    if (endRow > targetRow) out += `\x1b[${endRow - targetRow}A`;
    out += '\r';
    if (targetCol > 0) out += `\x1b[${targetCol}C`;

    this.cursorRow = targetRow;
    this.host.write(out);
  }
}
