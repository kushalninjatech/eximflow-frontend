/**
 * Party-shaped demo data for the shared Files (W-07) and History (W-06) mocks, so PTY-03i shows KYC documents and
 * PTY-03k shows changes to real party fields instead of the generic order-like set. Built from the party's own
 * record (registrations, contacts, terms, bank accounts); synthetic, times relative to now.
 */
import { seedAuditMockFor, type AuditSeeder } from "@/lib/api/audit";
import { DAY, HOUR } from "@/lib/api/core/mock";
import { seedFilesMockFor, type FilesSeeder } from "@/lib/api/files";
import { maskTail } from "../logic/banking";
import { getParty, listBankAccounts } from "./state";

const PDF = "application/pdf";
const JPG = "image/jpeg";

function partyOrNull(id: string) {
  try {
    return getParty(id);
  } catch {
    return null;
  }
}

/** Seeded per party; a hash of the id keeps sizes and ages stable between reloads. */
function seedOf(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

export const partyFiles: FilesSeeder = (subject, make) => {
  const p = partyOrNull(subject.id);
  if (!p) return null;
  const h = seedOf(p.id);
  const slug = (p.display_name ?? p.legal_name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const files = [
    make(`${slug}-registration-certificate.pdf`, PDF, 210_000 + (h % 90_000), 120 * DAY + (h % 40) * DAY, { label: "Certificate of incorporation", document_type_code: "OTHER", linked_by: "usr_demo_sofia" }),
  ];
  const first = p.tax_ids[0];
  if (first) files.unshift(make(`${slug}-${first.type.toLowerCase()}-certificate.pdf`, PDF, 96_000 + (h % 50_000), 60 * DAY + (h % 20) * DAY, { label: `${first.type} registration certificate`, doc_number: first.value, document_type_code: "OTHER", linked_by: "usr_demo_lucia" }));
  if (p.roles.includes("customer")) files.unshift(make(`${slug}-kyc-form-signed.pdf`, PDF, 340_000 + (h % 120_000), 30 * DAY + (h % 9) * DAY, { label: "KYC form (signed)", document_type_code: "OTHER", linked_by: "usr_demo_arjun" }));
  if (p.roles.includes("supplier")) files.unshift(make(`${slug}-iso-9001.pdf`, PDF, 180_000 + (h % 60_000), 45 * DAY, { label: "ISO 9001 certificate", document_type_code: "OTHER", linked_by: "usr_demo_lucia" }));
  if (p.roles.some((r) => r !== "customer" && r !== "supplier" && r !== "consignee")) files.unshift(make(`${slug}-licence.pdf`, PDF, 150_000 + (h % 40_000), 20 * DAY, { label: "Operating licence", document_type_code: "OTHER", linked_by: "usr_demo_sofia" }));
  files.push(make(`${slug}-visiting-card.jpg`, JPG, 640_000 + (h % 300_000), 200 * DAY, { linked_by: "usr_demo_kwame" }));
  return files;
};

export const partyAudit: AuditSeeder = (subject, make) => {
  const p = partyOrNull(subject.id);
  if (!p) return null;
  const name = p.display_name ?? p.legal_name;
  const out = [];
  const contact = p.contacts.find((c) => c.phone) ?? p.contacts[0];
  if (p.payment_terms_days) {
    const before = p.payment_terms_days > 30 ? p.payment_terms_days - 15 : p.payment_terms_days + 15;
    out.push(make(5 * HOUR, "usr_demo_kwame", "human", "update", null, [{ field: "payment_terms_days", label: "Payment terms (days)", old: before, new: p.payment_terms_days }]));
  }
  if (p.website && p.email_domains.length)
    out.push(
      make(2 * DAY, null, "ai", "update", "Email reading proposed this from a signature; Sofia Lindqvist accepted it", [
        { field: "website", label: "Website", old: null, new: p.website },
      ], `run_mock_${p.id.slice(0, 4)}`),
    );
  if (contact?.phone)
    out.push(make(6 * DAY, "usr_demo_sofia", "human", "update", null, [{ field: `contact.${contact.id}.phone`, label: `Contact ${contact.name} · phone`, old: null, new: contact.phone }]));
  try {
    const acct = listBankAccounts(p.id).find((a) => a.iban || a.account_number);
    if (acct)
      out.push(
        make(12 * DAY, "usr_demo_kwame", "human", "update", `Bank account ${acct.label} verified by call-back`, [
          // History carries masked identifiers only (••••1234), whoever is reading.
          { field: `bank_account.${acct.id}.${acct.iban ? "iban" : "account_number"}`, label: `Bank account ${acct.label}`, old: null, new: maskTail(acct.iban ?? acct.account_number) },
          { field: `bank_account.${acct.id}.verified`, label: "Verified", old: false, new: true },
        ]),
      );
  } catch {
    /* role without master:read */
  }
  if (p.default_incoterm)
    out.push(make(20 * DAY, "usr_demo_arjun", "human", "update", null, [
      { field: "default_incoterm", label: "Default Incoterm", old: p.default_incoterm === "FOB" ? "EXW" : "FOB", new: p.default_incoterm },
      ...(p.default_incoterm_place ? [{ field: "default_incoterm_place", label: "Incoterm place", old: null, new: p.default_incoterm_place }] : []),
    ]));
  out.push(make(Math.max(30 * DAY, Date.now() - Date.parse(p.created_at)), "usr_demo_sofia", "human", "create", `Added ${name}`, []));
  return out;
};

export function registerPartySubjectSeeds() {
  seedFilesMockFor("party", partyFiles);
  seedAuditMockFor("party", partyAudit);
}
