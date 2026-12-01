import type { ThreadDetail } from "./types";

/** Default reply per thread when no instruction is given (what the AI would suggest). */
const DEFAULT_REPLY: Record<string, string> = {
  "th-po-4500-2231":
    "Thank you for purchase order 4500-2231 for 160 drums of ethyl acetate, CIF Hamburg. We confirm receipt and will send the proforma invoice shortly, with shipment planned before 20 January.",
  "th-bl-0409":
    "Thank you for BL draft v2. Before we can approve it, please correct the consignee details and the container count so they match our commercial invoice. A marked-up copy follows separately.",
  "th-wa-0418": "Thanks Ravi, noted. Please share the submission reference once the DG declaration is filed.",
  "th-coa-0415": "Thank you for the COA for batch PCM-2611. Please send the certificate of origin by tomorrow so we can complete the document set before loading.",
  "th-bkg-0421": "Thank you for confirming booking 26MUN-118204. Shipping instructions will follow before the SI cut-off.",
};

function firstName(t: ThreadDetail): string | null {
  const inbound = [...t.messages].reverse().find((m) => m.direction === "in");
  if (!inbound) return null;
  const name = inbound.author.split(/[\s·]/)[0];
  return /^(QA|CMA|Unknown|BlueWave)$/i.test(name) ? null : name;
}

function sentence(s: string): string {
  const trimmed = s.trim().replace(/\s+/g, " ");
  if (!trimmed) return "";
  const cap = trimmed[0].toUpperCase() + trimmed.slice(1);
  return /[.!?]$/.test(cap) ? cap : `${cap}.`;
}

/**
 * Body of a reply draft for a thread. The mock adapter uses this; the backend drafts with the model.
 * WhatsApp replies stay short and informal; email replies get a greeting and sign-off.
 */
export function draftReplyBody(t: ThreadDetail, instruction: string, signer = "Priya Kapoor"): string {
  const core = instruction.trim() ? sentence(instruction) : (DEFAULT_REPLY[t.id] ?? "Thank you for your message. We will come back to you shortly.");
  const name = firstName(t);
  if (t.channel === "whatsapp") return `${name ? `Hi ${name}, ` : ""}${core}`;
  const greeting = name ? `Dear ${name},` : "Hello,";
  return `${greeting}\n\n${core}\n\nBest regards,\n${signer}\nMeridian Exports`;
}
