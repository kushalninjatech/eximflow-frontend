"use client";

// PTY-03a Overview — who they are (registrations, contact points), what is open with them, what they owe, and
// what needs attention (overdue invoices, bank accounts waiting for a second person).
import Link from "next/link";
import { Avatar, Skeleton, Stat } from "@/components/ui";
import { FieldList, HiddenForRole, InlineField, MoneyText, NotStated } from "@/components/patterns";
import { formatRelative } from "@/lib/format";
import { usePartySummary, type PartyDetail } from "@/lib/api/parties";
import { addressLines, defaultAddress, primaryContact, toOverview } from "@/lib/api/parties/logic";
import { RegistrationsList } from "./registrations";
import { usePartyWrite } from "./use-party-write";
import { FactRow, Section, languageName, usePartiesT } from "./shared";
import { IconAlert, IconChevronRight } from "@/components/ui/icons";

export function PartyOverview({ party: p, readOnly }: { party: PartyDetail; readOnly: boolean }) {
  const t = usePartiesT();
  const summary = usePartySummary(p.id);
  const write = usePartyWrite(p);
  const o = summary.data ? toOverview(summary.data) : null;
  const contact = primaryContact(p.contacts);
  const registered = defaultAddress(p.addresses, "registered") ?? p.addresses[0] ?? null;
  const customer = p.roles.some((r) => r === "customer" || r === "consignee");
  const supplier = p.roles.includes("supplier");

  const stats = [
    customer && { key: "quotations", label: t("overview.openQuotations"), value: o?.openQuotations, href: `/sales/quotations?customer_id=${p.id}` },
    customer && { key: "orders", label: t("overview.openSalesOrders"), value: o?.openSalesOrders, href: `/sales/orders?customer_id=${p.id}` },
    supplier && { key: "pos", label: t("overview.openPurchaseOrders"), value: o?.openPurchaseOrders, href: `/purchasing/orders?supplier_id=${p.id}` },
    { key: "shipments", label: t("overview.activeShipments"), value: o?.activeShipments, href: `/shipments?customer=${p.id}`, hint: o ? t("overview.inTransit", { count: o.inTransit }) : undefined },
  ].filter(Boolean) as { key: string; label: string; value: number | undefined; href: string; hint?: string }[];

  return (
    <div className="flex flex-col gap-5">
      {o && o.attention.length > 0 && (
        <ul aria-label={t("overview.attention")} className="m-0 flex list-none flex-col gap-2 p-0">
          {o.attention.includes("unverified_bank_accounts") && (
            <li>
              <Link href={`/parties/${p.id}?tab=bank`} className="flex items-center gap-3 rounded-card border border-warn-line bg-warn-tint px-3.5 py-2.5 min-h-11 text-[13px] text-ink-2 hover:text-ink">
                <IconAlert size={15} className="shrink-0 text-warn-ink" aria-hidden="true" />
                <span className="flex-1">{t("overview.unverifiedBank", { count: o.unverifiedBankAccounts })}</span>
                <IconChevronRight size={14} className="text-ink-4 rtl:-scale-x-100" aria-hidden="true" />
              </Link>
            </li>
          )}
          {o.attention.includes("overdue_invoices") && (
            <li>
              <Link href={`/parties/${p.id}?tab=money`} className="flex items-center gap-3 rounded-card border border-block-line bg-block-tint px-3.5 py-2.5 min-h-11 text-[13px] text-ink-2 hover:text-ink">
                <IconAlert size={15} className="shrink-0 text-block-ink" aria-hidden="true" />
                <span className="flex-1">{t("overview.overdueInvoices", { count: o.overdueInvoices })}</span>
                <IconChevronRight size={14} className="text-ink-4 rtl:-scale-x-100" aria-hidden="true" />
              </Link>
            </li>
          )}
        </ul>
      )}

      <div className={`grid gap-3 max-lg:[&>*:last-child:nth-child(odd)]:col-span-2 ${stats.length >= 4 ? "grid-cols-2 lg:grid-cols-4" : stats.length === 3 ? "grid-cols-2 lg:grid-cols-3" : "grid-cols-2"}`}>
        {stats.map((s) => (
          <Stat key={s.key} label={s.label} value={s.value ?? "–"} href={s.href} hint={s.hint} loading={summary.isLoading} />
        ))}
      </div>

      <div className="grid gap-5 2xl:grid-cols-2">
        <Section title={t("overview.identity")}>
          <dl className="m-0 px-4 py-1.5 md:px-5">
            <FactRow label={t("overview.registrations")}>
              <RegistrationsList country={p.country} taxIds={p.tax_ids} />
            </FactRow>
            <FactRow label={t("fields.legalName")}>
              <span dir="auto">{p.legal_name}</span>
            </FactRow>
            <FactRow label={t("fields.website")}>
              {p.website ? (
                <a href={p.website} target="_blank" rel="noreferrer noopener" className="text-action hover:underline">
                  {p.website.replace(/^https?:\/\//, "")}
                </a>
              ) : (
                <NotStated />
              )}
            </FactRow>
            <FactRow label={t("fields.emailDomains")}>{p.email_domains.length ? <span className="mono text-[13px]">{p.email_domains.join(", ")}</span> : <NotStated />}</FactRow>
            <FactRow label={t("fields.language")}>{p.language ? languageName(p.language) : <NotStated />}</FactRow>
            <FactRow label={t("fields.channel")}>{p.preferred_channel ? t(`channels.${p.preferred_channel}`) : <NotStated />}</FactRow>
            <FactRow label={t("overview.registeredAddress")}>
              {registered ? (
                <span className="flex flex-col">
                  {addressLines(registered).map((l) => (
                    <span key={l} dir="auto">
                      {l}
                    </span>
                  ))}
                </span>
              ) : (
                <NotStated />
              )}
            </FactRow>
          </dl>
        </Section>

        <div className="flex flex-col gap-5">
          <Section title={t("overview.money")}>
            <div className="px-4 py-3 md:px-5">
              {summary.isLoading ? (
                <Skeleton className="h-16 w-full" />
              ) : !o ? (
                <NotStated />
              ) : o.receivables === null ? (
                <dl className="m-0">
                  <FactRow label={t("overview.receivables")}>
                    <HiddenForRole permission="finance:read" />
                  </FactRow>
                </dl>
              ) : (
                <dl className="m-0">
                  <FactRow label={t("overview.receivables")}>
                    {o.receivables.length ? (
                      <span className="flex flex-col gap-0.5">
                        {o.receivables.map((m) => (
                          <MoneyText key={m.currency} value={m} />
                        ))}
                      </span>
                    ) : (
                      <span className="text-ink-3">{t("overview.nothingOwed")}</span>
                    )}
                  </FactRow>
                  {o.overdue && o.overdue.length > 0 && (
                    <FactRow label={t("overview.overdue")}>
                      <span className="flex flex-col gap-0.5 text-block-ink">
                        {o.overdue.map((m) => (
                          <MoneyText key={m.currency} value={m} className="text-block-ink" />
                        ))}
                      </span>
                    </FactRow>
                  )}
                  {o.openOrderValue && o.openOrderValue.length > 0 && (
                    <FactRow label={t("overview.openOrderValue")}>
                      <span className="flex flex-col gap-0.5">
                        {o.openOrderValue.map((m) => (
                          <MoneyText key={m.currency} value={m} />
                        ))}
                      </span>
                    </FactRow>
                  )}
                  <FactRow label={t("overview.lastContact")}>{o.lastContactAt ? <span title={o.lastContactAt}>{formatRelative(o.lastContactAt)}</span> : <NotStated />}</FactRow>
                </dl>
              )}
            </div>
          </Section>

          <Section
            title={t("overview.primaryContact")}
            actions={
              <Link href={`/parties/${p.id}?tab=contacts`} className="text-[12.5px] text-action hover:underline max-md:inline-flex max-md:min-h-11 max-md:items-center">
                {t("overview.allContacts", { count: p.contacts.length })}
              </Link>
            }
          >
            <div className="px-4 py-3 md:px-5">
              {contact ? (
                <div className="flex items-start gap-3">
                  <Avatar name={contact.name} size="md" outside />
                  <div className="flex min-w-0 flex-col gap-0.5 text-[13px]">
                    <span className="font-medium text-ink" dir="auto">
                      {contact.name}
                    </span>
                    {contact.title && <span className="text-ink-4">{contact.title}</span>}
                    {contact.email && (
                      <a href={`mailto:${contact.email}`} className="block min-h-6 truncate leading-6 text-action hover:underline max-md:py-2.5">
                        {contact.email}
                      </a>
                    )}
                    {contact.phone && (
                      <a href={`tel:${contact.phone}`} className="mono inline-flex min-h-6 items-center text-ink-3 max-md:min-h-11" dir="ltr">
                        {contact.phone}
                      </a>
                    )}
                  </div>
                </div>
              ) : (
                <p className="m-0 text-[13px] text-ink-4">{t("overview.noContact")}</p>
              )}
            </div>
          </Section>
        </div>
      </div>

      <Section title={t("fields.notes")}>
        <div className="px-4 py-1 md:px-5">
          <FieldList>
            <InlineField
              label={t("fields.notes")}
              value={p.notes ?? ""}
              display={p.notes ? <span className="whitespace-pre-line">{p.notes}</span> : <NotStated />}
              field={{ type: "textarea", maxLength: 2000 }}
              className="grid-cols-[minmax(0,10rem)_minmax(0,1fr)]! max-sm:grid-cols-1! max-sm:gap-0.5"
              readOnly={readOnly}
              onSave={(v) => write.save({ notes: v.trim() || null })}
            />
          </FieldList>
        </div>
      </Section>
      {write.dialog}
    </div>
  );
}
