import type { AnswerBlock, Conversation, PurserMessage } from "./types";

function blockText(b: AnswerBlock): string {
  switch (b.type) {
    case "text":
    case "note":
      return b.text;
    case "risks":
      return b.items.map((r) => `${r.ref} ${r.who} ${r.why} ${r.what}`).join(" ");
    case "actions":
      return b.items.map((a) => `${a.title} ${a.detail}`).join(" ");
    case "table":
      return [...b.columns, ...b.rows.flatMap((r) => r.cells)].join(" ");
    default:
      return "";
  }
}

const messageText = (m: PurserMessage) => (m.role === "user" ? (m.text ?? "") : (m.blocks ?? []).map(blockText).join(" ")).replace(/\s+/g, " ").trim();

/** About 70 characters around the first word that matched. */
function snippetAround(text: string, word: string): string {
  const at = text.toLowerCase().indexOf(word);
  const start = Math.max(0, at - 24);
  const end = Math.min(text.length, at + word.length + 46);
  return `${start > 0 ? "…" : ""}${text.slice(start, end).trim()}${end < text.length ? "…" : ""}`;
}

/**
 * Mock of the server-side history search: every word must appear in the title or somewhere in the conversation.
 * Returns a snippet from the messages when the title alone doesn't match.
 */
export function searchConversation(c: Conversation, q: string): { snippet: string | null } | null {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return { snippet: null };
  const texts = c.messages.map(messageText);
  const all = [c.title, ...texts].join(" ").toLowerCase();
  if (!words.every((w) => all.includes(w))) return null;
  if (words.every((w) => c.title.toLowerCase().includes(w))) return { snippet: null };
  const first = words.find((w) => !c.title.toLowerCase().includes(w)) ?? words[0];
  const text = texts.find((t) => t.toLowerCase().includes(first));
  return { snippet: text ? snippetAround(text, first) : null };
}
