/**
 * Pseudo-localisation for `en-XA`: accents every letter, pads by ~30% and brackets each message, so
 * hard-coded strings (no accents), truncation (no closing bracket) and concatenation stand out.
 * ICU arguments (`{count}`), plural/select keywords, `#` and rich-text tags (`<b>…</b>`) are preserved.
 */

const MAP: Record<string, string> = {
  a: "á", b: "ƀ", c: "ç", d: "ð", e: "é", f: "ƒ", g: "ĝ", h: "ĥ", i: "í", j: "ĵ", k: "ķ", l: "ļ", m: "ɱ",
  n: "ñ", o: "ó", p: "þ", q: "ǫ", r: "ŕ", s: "š", t: "ţ", u: "ú", v: "ṽ", w: "ŵ", x: "ẋ", y: "ý", z: "ž",
  A: "Á", B: "Ɓ", C: "Ç", D: "Ð", E: "É", F: "Ƒ", G: "Ĝ", H: "Ĥ", I: "Í", J: "Ĵ", K: "Ķ", L: "Ļ", M: "Ṁ",
  N: "Ñ", O: "Ó", P: "Þ", Q: "Ǫ", R: "Ŕ", S: "Š", T: "Ţ", U: "Ú", V: "Ṽ", W: "Ŵ", X: "Ẋ", Y: "Ý", Z: "Ž",
};

const PLURALISH = new Set(["plural", "select", "selectordinal"]);

function accent(text: string): string {
  let out = "";
  for (const ch of text) out += MAP[ch] ?? ch;
  return out;
}

/** Transforms literal text, leaving ICU syntax intact. `inPlural` keeps `#` as-is. */
function transform(src: string, start: number, stopAtBrace: boolean): { out: string; end: number; letters: number } {
  let out = "";
  let letters = 0;
  let i = start;
  while (i < src.length) {
    const ch = src[i];
    if (ch === "}" && stopAtBrace) return { out, end: i, letters };
    if (ch === "'" ) {
      // ICU quoting: '' is a literal quote, '{…}' is literal text
      const close = src.indexOf("'", i + 1);
      if (close === i + 1) { out += "''"; i += 2; continue; }
      if (close > i && /[{}#<]/.test(src[i + 1] ?? "")) { out += src.slice(i, close + 1); i = close + 1; continue; }
      out += ch; i++; continue;
    }
    if (ch === "<") {
      const close = src.indexOf(">", i);
      if (close > i) { out += src.slice(i, close + 1); i = close + 1; continue; }
    }
    if (ch === "{") {
      const arg = parseArgument(src, i);
      out += arg.out;
      letters += arg.letters;
      i = arg.end + 1;
      continue;
    }
    if (/\p{L}/u.test(ch)) letters++;
    out += MAP[ch] ?? ch;
    i++;
  }
  return { out, end: i, letters };
}

/** Parses `{name}` / `{name, type}` / `{name, plural, one {…} other {…}}` starting at the `{`. */
function parseArgument(src: string, open: number): { out: string; end: number; letters: number } {
  let i = open + 1;
  let header = "";
  while (i < src.length && src[i] !== "}" && src[i] !== "{") {
    header += src[i];
    i++;
  }
  const parts = header.split(",").map((p) => p.trim());
  const type = parts[1];
  if (!type || !PLURALISH.has(type)) {
    // simple or formatted argument: copy verbatim up to the matching brace
    let depth = 1;
    let j = open + 1;
    while (j < src.length && depth > 0) {
      if (src[j] === "{") depth++;
      else if (src[j] === "}") depth--;
      j++;
    }
    return { out: src.slice(open, j), end: j - 1, letters: 0 };
  }
  // plural / select: header ends with ',' then "key {message} key {message} …"
  let out = "{" + header;
  let letters = 0;
  while (i < src.length && src[i] !== "}") {
    if (src[i] === "{") {
      const inner = transform(src, i + 1, true);
      out += "{" + inner.out + "}";
      letters = Math.max(letters, inner.letters);
      i = inner.end + 1;
    } else {
      out += src[i];
      i++;
    }
  }
  return { out: out + "}", end: i, letters };
}

export function pseudoMessage(message: string): string {
  const { out, letters } = transform(message, 0, false);
  const pad = "~".repeat(Math.max(1, Math.ceil(letters * 0.3)));
  return `[${out} ${pad}]`;
}

type Tree = { [key: string]: string | Tree };

/** Pseudo-localises every string in a message tree. */
export function pseudoMessages<T extends Tree>(tree: T): T {
  const out: Tree = {};
  for (const [k, v] of Object.entries(tree)) out[k] = typeof v === "string" ? pseudoMessage(v) : pseudoMessages(v);
  return out as T;
}

export { accent as pseudoAccent };
