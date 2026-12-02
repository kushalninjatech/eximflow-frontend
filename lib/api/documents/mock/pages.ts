/**
 * Synthetic page images for the demo: an A4 page (SVG data URL) that prints each field's text where its evidence box
 * is, so the review screen's boxes land on the words they point at. The real API serves PNGs rendered from the file.
 */
import type { DocumentField, DocumentPageImage } from "../types";

export const PAGE_W = 1240;
export const PAGE_H = 1754;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function svgPage(title: string, subtitle: string, items: { x: number; y: number; text: string; label: string }[], page: number, pages: number): string {
  const rows = items
    .map((it) => {
      const x = Math.round(it.x * PAGE_W);
      const y = Math.round(it.y * PAGE_H);
      const lines = wrap(it.text, 40).slice(0, 3);
      return `<text x="${x}" y="${y - 6}" font-size="15" fill="#8a8a80">${esc(it.label)}</text>${lines.map((l, i) => `<text x="${x}" y="${y + 22 + i * 26}" font-size="22" fill="#1d1d1b">${esc(l.slice(0, 70))}</text>`).join("")}`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${PAGE_W}" height="${PAGE_H}" viewBox="0 0 ${PAGE_W} ${PAGE_H}" font-family="Helvetica, Arial, sans-serif"><rect width="100%" height="100%" fill="#ffffff"/><text x="96" y="120" font-size="34" font-weight="700" fill="#1d1d1b">${esc(title)}</text><text x="96" y="158" font-size="18" fill="#55554f">${esc(subtitle)}</text><line x1="96" y1="182" x2="${PAGE_W - 96}" y2="182" stroke="#d9d9d2" stroke-width="2"/>${rows}<text x="${PAGE_W / 2}" y="${PAGE_H - 60}" font-size="16" text-anchor="middle" fill="#8a8a80">${page} / ${pages}</text></svg>`;
}

/** Break text into lines of at most `width` characters at spaces, so a value stays inside its column. */
function wrap(text: string, width: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      if (line && (line + " " + word).length > width) {
        out.push(line);
        line = word;
      } else line = line ? `${line} ${word}` : word;
    }
    if (line) out.push(line.slice(0, width + 8));
  }
  return out;
}

const dataUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** Page images for a received document, with each field's value drawn at its evidence box. */
export function receivedPages(title: string, subtitle: string, fields: readonly DocumentField[], pageCount: number): DocumentPageImage[] {
  return Array.from({ length: pageCount }, (_, i) => {
    const page = i + 1;
    const items = fields.flatMap((f) =>
      f.evidence
        .filter((e) => e.page_number === page)
        .map((e) => {
          const b = e.boxes[0] ?? e.bbox;
          return { x: b?.x0 ?? 0.08, y: b?.y0 ?? 0.2, text: e.quote, label: f.label };
        }),
    );
    return { page_number: page, width_px: PAGE_W, height_px: PAGE_H, has_text_layer: true, image_url: dataUrl(svgPage(title, subtitle, items, page, pageCount)) };
  });
}

/** Page images for a generated document: its key printed values in a simple layout. */
export function generatedPages(title: string, subtitle: string, values: Record<string, string | null>, pageCount = 1): DocumentPageImage[] {
  const entries = Object.entries(values).filter(([, v]) => v);
  return Array.from({ length: pageCount }, (_, i) => {
    const page = i + 1;
    const items = page === 1 ? entries.map(([label, text], j) => ({ x: j % 2 ? 0.52 : 0.08, y: 0.14 + Math.floor(j / 2) * 0.075, text: text as string, label })) : [];
    return { page_number: page, width_px: PAGE_W, height_px: PAGE_H, has_text_layer: true, image_url: dataUrl(svgPage(title, subtitle, items, page, pageCount)) };
  });
}

/** Where field `index` of a document's reading sits: two columns, top to bottom (normalised 0..1). */
export function slotBox(index: number, lines = 1): { x0: number; y0: number; x1: number; y1: number } {
  const col = index % 2;
  const row = Math.floor(index / 2);
  const x0 = col ? 0.52 : 0.08;
  const y0 = 0.14 + row * 0.075;
  return { x0, y0, x1: x0 + 0.4, y1: y0 + 0.018 + lines * 0.015 };
}
