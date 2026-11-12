// Tolerant parser for a JSON document that is still being streamed. Unlike the
// SDK's vendored partial parser (which drops unfinished strings), it keeps a
// string value that is still being written, so a field can grow on screen.
// Unfinished keys, numbers and literals are dropped, since they may still
// change. Returns undefined for empty input or text that breaks JSON syntax;
// never throws.

const END = Symbol("end of input");
type Parsed = unknown | typeof END;

class Parser {
  private pos = 0;

  constructor(private readonly text: string) {}

  eof(): boolean {
    return this.pos >= this.text.length;
  }

  skipWhitespace(): void {
    while (!this.eof() && /\s/.test(this.text[this.pos])) this.pos++;
  }

  // A value, or END if the input stops before anything usable.
  value(): Parsed {
    this.skipWhitespace();
    if (this.eof()) return END;
    const char = this.text[this.pos];
    if (char === "{") return this.object();
    if (char === "[") return this.array();
    if (char === '"') return this.string().value;
    if (char === "-" || (char >= "0" && char <= "9")) return this.number();
    return this.literal();
  }

  private object(): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    this.pos++; // {
    for (;;) {
      this.skipWhitespace();
      if (this.eof()) return result;
      if (this.text[this.pos] === "}") {
        this.pos++;
        return result;
      }
      if (Object.keys(result).length > 0) {
        this.expect(",");
        this.skipWhitespace();
        if (this.eof()) return result;
      }
      if (this.text[this.pos] !== '"') throw new SyntaxError("Expected a key");
      const key = this.string();
      if (!key.complete) return result;
      this.skipWhitespace();
      if (this.eof()) return result;
      this.expect(":");
      const value = this.value();
      if (value === END) return result;
      result[key.value] = value;
    }
  }

  private array(): unknown[] {
    const result: unknown[] = [];
    this.pos++; // [
    for (;;) {
      this.skipWhitespace();
      if (this.eof()) return result;
      if (this.text[this.pos] === "]") {
        this.pos++;
        return result;
      }
      if (result.length > 0) {
        this.expect(",");
        this.skipWhitespace();
        if (this.eof()) return result;
      }
      const value = this.value();
      if (value === END) return result;
      result.push(value);
    }
  }

  private string(): { value: string; complete: boolean } {
    this.pos++; // opening quote
    let value = "";
    while (!this.eof()) {
      const char = this.text[this.pos];
      if (char === '"') {
        this.pos++;
        return { value, complete: true };
      }
      if (char !== "\\") {
        value += char;
        this.pos++;
        continue;
      }
      // An escape cut off by the end of the input is dropped.
      const escape = this.text[this.pos + 1];
      if (escape === undefined) break;
      if (escape === "u") {
        const hex = this.text.slice(this.pos + 2, this.pos + 6);
        if (hex.length < 4) break;
        if (!/^[0-9a-fA-F]{4}$/.test(hex)) throw new SyntaxError("Bad unicode escape");
        value += String.fromCharCode(parseInt(hex, 16));
        this.pos += 6;
        continue;
      }
      const decoded = SIMPLE_ESCAPES[escape];
      if (decoded === undefined) throw new SyntaxError("Bad escape");
      value += decoded;
      this.pos += 2;
    }
    this.pos = this.text.length;
    return { value, complete: false };
  }

  private number(): Parsed {
    const match = /^-?\d+(\.\d+)?([eE][+-]?\d+)?/.exec(this.text.slice(this.pos));
    if (!match) {
      if (/^-?$/.test(this.text.slice(this.pos))) return this.atEnd();
      throw new SyntaxError("Bad number");
    }
    this.pos += match[0].length;
    // A number that reaches the end of the input may still be growing.
    if (this.eof() || /[.eE+-]/.test(this.text[this.pos] ?? "")) return this.atEnd();
    return Number(match[0]);
  }

  private literal(): Parsed {
    const rest = this.text.slice(this.pos);
    for (const [word, value] of LITERALS) {
      if (rest.startsWith(word)) {
        this.pos += word.length;
        return value;
      }
      if (word.startsWith(rest)) return this.atEnd();
    }
    throw new SyntaxError("Unexpected character");
  }

  private atEnd(): typeof END {
    this.pos = this.text.length;
    return END;
  }

  private expect(char: string): void {
    if (this.text[this.pos] !== char) throw new SyntaxError(`Expected "${char}"`);
    this.pos++;
  }
}

const SIMPLE_ESCAPES: Record<string, string> = {
  '"': '"',
  "\\": "\\",
  "/": "/",
  b: "\b",
  f: "\f",
  n: "\n",
  r: "\r",
  t: "\t",
};

const LITERALS: ReadonlyArray<[string, unknown]> = [
  ["true", true],
  ["false", false],
  ["null", null],
];

export function parsePartialJson(text: string): unknown {
  const parser = new Parser(text);
  try {
    const value = parser.value();
    if (value === END) return undefined;
    parser.skipWhitespace();
    if (!parser.eof()) return undefined; // trailing garbage
    return value;
  } catch (error) {
    if (error instanceof SyntaxError) return undefined;
    throw error;
  }
}
