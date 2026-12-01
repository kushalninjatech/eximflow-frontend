import { DAY, fromNow } from "@/lib/api/core/mock";
import { fixtureId } from "@/lib/api/setup/mock-kit";
import { PURPOSE_LABELS, type MessageTemplate } from "./logic";

const mt = (n: number, t: Partial<MessageTemplate> & Pick<MessageTemplate, "name" | "purpose" | "body_template">): MessageTemplate => ({
  id: fixtureId(46, n),
  channel: "email",
  description: null,
  locale: "en",
  subject_template: null,
  subject_type: null,
  whatsapp_language: null,
  whatsapp_parameters: [],
  whatsapp_template_name: null,
  archived_at: null,
  created_at: fromNow(-150 * DAY),
  updated_at: fromNow(-20 * DAY),
  version: 1,
  purpose_label: PURPOSE_LABELS[t.purpose],
  ...t,
});

export function messageTemplateFixtures(): MessageTemplate[] {
  return [
    mt(1, { name: "Quotation cover", purpose: "quote_cover", subject_type: "quotation", subject_template: "Quotation {{ quotation.ref }} from {{ company.name }}", body_template: "Dear {{ contact.name }},\n\nPlease find our quotation {{ quotation.ref }} for {{ quotation.currency }} {{ quotation.total }}, valid until {{ quotation.valid_until }}.\n\nBest regards,\n{{ sender.name }}" }),
    mt(2, { name: "SI to forwarder", purpose: "si_to_forwarder", subject_type: "shipment", subject_template: "Shipping instructions — {{ shipment.ref }} / {{ shipment.booking_number }}", body_template: "Hello {{ contact.name }},\n\nAttached are the shipping instructions for {{ shipment.ref }} ({{ shipment.containers }}), {{ shipment.pol }} to {{ shipment.pod }}.\n{% if shipment.vessel %}Vessel: {{ shipment.vessel }} {{ shipment.voyage }}\n{% endif %}\nPlease send the draft BL for approval.\n\n{{ sender.name }}" }),
    mt(3, { name: "Shipment advice", purpose: "shipment_advice", subject_type: "shipment", subject_template: "Shipped: {{ shipment.ref }}, ETA {{ shipment.eta }}", body_template: "Dear {{ contact.name }},\n\nYour order {{ sales_order.customer_po }} has shipped from {{ shipment.pol }} on {{ shipment.etd }}, ETA {{ shipment.pod }} {{ shipment.eta }}.\n{% if shipment.bl_number %}BL: {{ shipment.bl_number }}\n{% endif %}\nRegards,\n{{ sender.name }}" }),
    mt(4, { name: "Payment reminder (gentle)", purpose: "payment_reminder", subject_type: "invoice", subject_template: "Reminder: invoice {{ invoice.ref }}", body_template: "Dear {{ contact.name }},\n\nA friendly reminder that {{ invoice.currency }} {{ invoice.outstanding }} on invoice {{ invoice.ref }} is due on {{ invoice.due_date }}.\n\nThank you,\n{{ sender.name }}" }),
    mt(5, { name: "Recordatorio de pago", purpose: "payment_reminder", subject_type: "invoice", locale: "es", subject_template: "Recordatorio: factura {{ invoice.ref }}", body_template: "Estimado/a {{ contact.name }}:\n\nLe recordamos que {{ invoice.currency }} {{ invoice.outstanding }} de la factura {{ invoice.ref }} vence el {{ invoice.due_date }}.\n\nSaludos,\n{{ sender.name }}" }),
    mt(6, { name: "Shipment advice (WhatsApp)", purpose: "shipment_advice", channel: "whatsapp", subject_type: "shipment", whatsapp_template_name: "shipment_advice_v2", whatsapp_language: "en", whatsapp_parameters: ["contact.name", "shipment.ref", "shipment.eta"], body_template: "Hi {{ contact.name }}, {{ shipment.ref }} has sailed. ETA {{ shipment.eta }}." }),
    mt(7, { name: "Old document cover", purpose: "document_cover", body_template: "Please find the documents attached.", archived_at: fromNow(-60 * DAY), version: 2 }),
  ];
}
