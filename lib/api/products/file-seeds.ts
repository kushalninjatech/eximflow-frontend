/**
 * Mock files on products: certificates and safety data sheets for PRD-03f, labelled the way the tab stores them
 * ("SDS · expires 2027-03-31") until FileLinkRead carries an expiry. Relative to the workspace day, so one is always
 * current, one expiring soon and one expired.
 */
import { DAY } from "@/lib/api/core";
import { registerMockFileSeed } from "@/lib/api/files";
import { pid } from "./fixtures";
import { todayIso } from "./mock-kit";

const PDF = "application/pdf";

function inDays(days: number): string {
  return new Date(Date.parse(`${todayIso()}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
}

const CERTS: Record<string, { name: string; label: string; days: number | null; ago: number; size: number }[]> = {
  [pid(1)]: [
    { name: "IPA-99-SDS-rev7.pdf", label: "SDS", days: 610, ago: 40, size: 412_880 },
    { name: "REACH-registration-IPA.pdf", label: "REACH", days: 38, ago: 300, size: 96_400 },
    { name: "ISO-9001-Narmada.pdf", label: "ISO", days: -9, ago: 380, size: 221_300 },
  ],
  [pid(2)]: [{ name: "GAA-SDS-rev4.pdf", label: "SDS", days: 420, ago: 90, size: 388_100 }],
  [pid(4)]: [
    { name: "halal-certificate-pepper.pdf", label: "Halal", days: 200, ago: 160, size: 152_000 },
    { name: "organic-NPOP-pepper.pdf", label: "Organic", days: 52, ago: 310, size: 133_700 },
  ],
  [pid(13)]: [{ name: "WHO-GMP-certificate.pdf", label: "GMP", days: 300, ago: 65, size: 205_600 }],
};

let done = false;
export function registerProductFileSeeds(): void {
  if (done) return;
  done = true;
  registerMockFileSeed("product", (subject, make) =>
    (CERTS[subject.id] ?? []).map((c) => make(c.name, PDF, c.size, c.ago * DAY, { label: c.days === null ? c.label : `${c.label} · expires ${inDays(c.days)}` })),
  );
}
