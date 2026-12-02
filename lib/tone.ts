import type { Tone } from "@/lib/api/core/types";

/** Tailwind classes per tone. Colour = meaning only: block (red), warn (amber), ok (green), info (blue). */
export const toneText: Record<Tone, string> = {
  block: "text-block",
  warn: "text-warn",
  ok: "text-ok",
  info: "text-action",
  neutral: "text-ink-2",
};

export const toneInk: Record<Tone, string> = {
  block: "text-block-ink",
  warn: "text-warn-ink",
  ok: "text-ok-ink",
  info: "text-action",
  neutral: "text-ink-3",
};

export const toneDot: Record<Tone, string> = {
  block: "bg-block",
  warn: "bg-warn",
  ok: "bg-ok",
  info: "bg-action",
  neutral: "bg-ink-4",
};

export const toneSoft: Record<Tone, string> = {
  block: "bg-block-tint text-block-ink",
  warn: "bg-warn-tint text-warn-ink",
  ok: "bg-ok-tint text-ok-ink",
  // action-hover: plain action on its tint is 4.3:1 at small sizes (light theme); the deeper blue clears 4.5:1.
  info: "bg-action-tint text-action-hover",
  neutral: "bg-canvas text-ink-3",
};

export const toneBorder: Record<Tone, string> = {
  block: "border-block-line",
  warn: "border-warn-line",
  ok: "border-ok-line",
  info: "border-action-tint",
  neutral: "border-hairline",
};
