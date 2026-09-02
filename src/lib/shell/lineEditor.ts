// A readline-ish input line for xterm: cursor movement, history, the usual
// control keys, and Tab completion over commands and filenames.

export interface EditorHost {
  write(data: string): void;
  /** Called with the finished line when the user presses Enter. */
  submit(line: string): void;
  interrupt(): void;
  clear(): void;
  /** Candidate completions for the word being typed. */
  complete(word: string, isCommand: boolean): Promise<string[]>;
}

const PRINTABLE = /^[\x20-\x7e -￿]+$/;

export class LineEditor {
  private line = '';
  private cursor = 0;
  private history: string[] = [];
  private historyAt = -1;
  private draft = '';
  private enabled = true;

  constructor(private host: EditorHost, private prompt: () => string) {}

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  writePrompt(): void {
    this.line = '';
    this.cursor = 0;
    this.historyAt = -1;
    this.host.write(this.prompt());
  }

  /** Feed xterm's onData here. */
  handle(data: string): void {
    if (data === '\x03') {
      this.host.write('^C\r\n');
      this.host.interrupt();
      if (this.enabled) this.writePrompt();
      return;
    }

    if (!this.enabled) return;

    switch (data) {
      case '\r':
        this.host.write('\r\n');
        this.submit();
        return;
      case '\x7f':
        this.backspace();
        return;
      case '\t':
        void this.completeWord();
        return;
      case '\x1b[A':
        this.recall(1);
        return;
      case '\x1b[B':
        this.recall(-1);
        return;
      case '\x1b[C':
        this.move(1);
        return;
      case '\x1b[D':
        this.move(-1);
        return;
      case '\x1b[H':
      case '\x1bOH':
      case '\x01':
        this.setCursor(0);
        return;
      case '\x1b[F':
      case '\x1bOF':
      case '\x05':
        this.setCursor(this.line.length);
        return;
      case '\x0c':
        this.host.clear();
        this.redraw();
        return;
      case '\x15':
        this.line = this.line.slice(this.cursor);
        this.cursor = 0;
        this.redraw();
        return;
      case '\x0b':
        this.line = this.line.slice(0, this.cursor);
        this.redraw();
        return;
      case '\x17':
        this.deleteWord();
        return;
      case '\x1b[3~':
        if (this.cursor < this.line.length) {
          this.line = this.line.slice(0, this.cursor) + this.line.slice(this.cursor + 1);
          this.redraw();
        }
        return;
      default:
        break;
    }

    if (PRINTABLE.test(data)) this.insert(data);
  }

  /** Used by drag-and-drop and the sidebar to type on the user's behalf. */
  insert(text: string): void {
    this.line = this.line.slice(0, this.cursor) + text + this.line.slice(this.cursor);
    this.cursor += text.length;
    this.redraw();
  }

  private submit(): void {
    const line = this.line.trim();
    this.line = '';
    this.cursor = 0;
    this.historyAt = -1;
    if (line && this.history[this.history.length - 1] !== line) this.history.push(line);
    this.host.submit(line);
  }

  private backspace(): void {
    if (this.cursor === 0) return;
    this.line = this.line.slice(0, this.cursor - 1) + this.line.slice(this.cursor);
    this.cursor--;
    this.redraw();
  }

  private deleteWord(): void {
    if (this.cursor === 0) return;
    const before = this.line.slice(0, this.cursor);
    const trimmed = before.replace(/\S+\s*$/, '');
    this.line = trimmed + this.line.slice(this.cursor);
    this.cursor = trimmed.length;
    this.redraw();
  }

  private move(delta: number): void {
    this.setCursor(this.cursor + delta);
  }

  private setCursor(position: number): void {
    const next = Math.max(0, Math.min(this.line.length, position));
    if (next === this.cursor) return;
    this.cursor = next;
    this.redraw();
  }

  private recall(direction: number): void {
    if (this.history.length === 0) return;
    if (this.historyAt === -1 && direction > 0) this.draft = this.line;

    const next = this.historyAt + direction;
    if (next < -1 || next >= this.history.length) return;

    this.historyAt = next;
    this.line = next === -1 ? this.draft : this.history[this.history.length - 1 - next];
    this.cursor = this.line.length;
    this.redraw();
  }

  private async completeWord(): Promise<void> {
    const before = this.line.slice(0, this.cursor);
    const match = /(\S*)$/.exec(before);
    const word = match ? match[1] : '';
    const isCommand = before.trimStart() === word;

    const candidates = await this.host.complete(word, isCommand);
    if (candidates.length === 0) return;

    if (candidates.length === 1) {
      this.insert(candidates[0].slice(word.length) + (candidates[0].endsWith('/') ? '' : ' '));
      return;
    }

    const shared = commonPrefix(candidates);
    if (shared.length > word.length) {
      this.insert(shared.slice(word.length));
      return;
    }

    this.host.write('\r\n' + candidates.join('  ') + '\r\n');
    this.redraw(true);
  }

  private redraw(fresh = false): void {
    if (fresh) this.host.write(this.prompt() + this.line);
    else this.host.write('\r\x1b[K' + this.prompt() + this.line);

    const back = this.line.length - this.cursor;
    if (back > 0) this.host.write(`\x1b[${back}D`);
  }
}

function commonPrefix(values: string[]): string {
  let prefix = values[0];
  for (const value of values.slice(1)) {
    while (!value.startsWith(prefix)) prefix = prefix.slice(0, -1);
  }
  return prefix;
}
