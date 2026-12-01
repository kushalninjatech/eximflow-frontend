// Synthetic demo data only (CLAUDE.md rule 5).
import type { ActionRule, Automation, AutomationsOverview, LearnedFact, NeverAutomaticAction } from "./types";

/** Brief §10: never automatic, whatever the policy. */
export const NEVER_AUTOMATIC: NeverAutomaticAction[] = [
  { key: "move_money", label: "Moving money", detail: "Payments, refunds and anything that releases funds" },
  { key: "bank_details", label: "Bank-detail changes", detail: "New or edited beneficiary accounts on any party" },
  { key: "first_contact", label: "First contact with a new recipient", detail: "The first message to anyone not yet in your parties" },
  { key: "gov_filing", label: "Government filings", detail: "ICEGATE, DGFT and e-BRC submissions" },
  { key: "lc_amendment", label: "LC amendments", detail: "Accepting or refusing a letter of credit amendment" },
  { key: "buyer_commitment", label: "Buyer-facing commitments", detail: "Changing price, quantity or dates promised to a buyer" },
  { key: "delete_data", label: "Deleting data", detail: "Removing documents, messages or records" },
];

const label = (key: string) => NEVER_AUTOMATIC.find((n) => n.key === key)?.label ?? key;

const rule = (action_type: string, text: string, level: ActionRule["level"] = null): ActionRule => ({ action_type, label: text, level, never_automatic: false });
const never = (action_type: string, text: string, reason: string): ActionRule => ({
  action_type,
  label: text,
  level: "always_ask",
  never_automatic: true,
  never_reason: label(reason),
});

function automations(): Automation[] {
  return [
    {
      key: "smart_inbox",
      name: "Smart inbox",
      job: "Sorts email and WhatsApp into the right shipment",
      status: "running",
      paused: false,
      level: "act_then_tell",
      stats: { today: { count: 212 }, accuracy: 0.991, approved_as_is: null },
      skills: ["Classify intent", "Link to shipment", "Spot fraud"],
      rules: [
        rule("link_message", "Link a message to a shipment"),
        rule("flag_fraud", "Flag a suspected fraud attempt"),
        never("bank_detail_request", "Act on a bank-detail change request", "bank_details"),
      ],
      suggestion: null,
    },
    {
      key: "document_reading",
      name: "Document reading",
      job: "Turns PDFs, scans and photos into checked fields",
      status: "running",
      paused: false,
      level: "act_then_tell",
      stats: { today: { count: 64, unit: "docs" }, accuracy: 0.996, approved_as_is: null },
      skills: ["BL", "Invoice", "Packing list", "COA"],
      rules: [
        rule("accept_fields", "Accept fields read with high confidence"),
        rule("attach_document", "Attach a document to its shipment"),
        never("delete_duplicate", "Delete a duplicate upload", "delete_data"),
      ],
      suggestion: null,
    },
    {
      key: "document_check",
      name: "Document check",
      job: "Compares every field across the shipment’s documents",
      status: "idle",
      paused: false,
      level: "ask_if_unsure",
      stats: { today: { count: 18, unit: "checks" }, accuracy: 0.989, approved_as_is: 0.94 },
      skills: ["UCP-aware", "HS codes", "Weights"],
      rules: [
        rule("mark_verified", "Mark a matching document as verified"),
        rule("raise_finding", "Raise a mismatch finding", "act_then_tell"),
        never("lc_amendment", "Accept an LC amendment", "lc_amendment"),
      ],
      suggestion: {
        id: "sug_doc_check_verified",
        action_type: "mark_verified",
        text: "24 verifications approved without edits — raise to Act, then tell me?",
        evidence: "Mark a matching document as verified · last 30 days, no rejections",
        from_level: "ask_if_unsure",
        to_level: "act_then_tell",
      },
    },
    {
      key: "follow_ups",
      name: "Follow-ups",
      job: "Chases suppliers, forwarders and CHAs for you",
      status: "waiting",
      paused: false,
      level: "always_ask",
      stats: { today: { count: 11, unit: "drafts" }, accuracy: null, approved_as_is: 0.82 },
      skills: ["Reminders", "Escalations", "Tone per party"],
      rules: [
        rule("routine_reminder", "Routine SI / VGM reminder to your regular forwarder"),
        rule("supplier_escalation", "Escalate a late document to a supplier"),
        never("first_contact", "First message to a new contact", "first_contact"),
        never("buyer_date_change", "Tell a buyer about a new shipment date", "buyer_commitment"),
      ],
      suggestion: {
        id: "sug_follow_ups_routine",
        action_type: "routine_reminder",
        text: "20 approvals without edits — raise to Ask if unsure?",
        evidence: "Routine SI / VGM reminders to your regular forwarder · since 2 Nov",
        from_level: "always_ask",
        to_level: "ask_if_unsure",
      },
    },
    {
      key: "freight_quotes",
      name: "Freight quotes",
      job: "Asks your forwarders for rates and lines them up",
      status: "idle",
      paused: false,
      level: "always_ask",
      stats: { today: { count: 4, unit: "quotes" }, accuracy: null, approved_as_is: 0.9 },
      skills: ["Rate requests", "Compare quotes", "Validity"],
      rules: [
        rule("request_rates", "Request rates from your regular forwarders"),
        never("new_forwarder", "Ask a new forwarder for a quote", "first_contact"),
        never("confirm_price", "Confirm a freight price to a buyer", "buyer_commitment"),
      ],
      suggestion: null,
    },
    {
      key: "live_tracking",
      name: "Live tracking",
      job: "Watches carriers, vessels and cut-offs",
      status: "running",
      paused: false,
      level: "act_then_tell",
      stats: { today: { count: 38, unit: "boxes" }, accuracy: 0.998, approved_as_is: null },
      skills: ["DCSA events", "ETA changes"],
      rules: [
        rule("update_eta", "Update ETA and milestones on a shipment"),
        rule("delay_notice", "Tell a buyer about a vessel delay", "always_ask"),
        never("shipping_bill", "File or amend a shipping bill on ICEGATE", "gov_filing"),
      ],
      suggestion: null,
    },
    {
      key: "collections",
      name: "Collections",
      job: "Matches payments and reminds buyers of dues",
      status: "idle",
      paused: false,
      level: "always_ask",
      stats: { today: { count: 3, unit: "matches" }, accuracy: 0.992, approved_as_is: 0.76 },
      skills: ["FIRA match", "Reminders", "Incentives"],
      rules: [
        rule("match_remittance", "Match a remittance to an invoice"),
        rule("due_reminder", "Remind a buyer of a payment due"),
        never("release_payment", "Release or refund a payment", "move_money"),
        never("file_ebrc", "File an e-BRC with DGFT", "gov_filing"),
      ],
      suggestion: null,
    },
  ];
}

function learned(): LearnedFact[] {
  return [
    { id: "mem_busan_notify", text: "Busan Textile Co. wants their customs broker as notify party on every BL.", source: "From 3 of your corrections on EXP-0377, 0391, 0409", status: "proposed" },
    { id: "mem_ravi_whatsapp", text: "Send DG reminders to Ravi on WhatsApp, not email.", source: "You moved 4 drafts from email to WhatsApp", status: "proposed" },
    { id: "mem_rhein_pdf", text: "Rhein Chemie wants documents as one combined PDF.", source: "From the buyer’s email on 12 Nov", status: "proposed" },
  ];
}

export function overviewFixture(): AutomationsOverview {
  return {
    kpis: { tasks_today: 46, tasks_without_you: 41, auto_accuracy: 0.994, fields_checked: 2180, approved_without_edits: 0.87, hours_saved_week: 19 },
    learned: learned(),
    automations: automations(),
    never_automatic: NEVER_AUTOMATIC,
  };
}
