"use client";

// PI-01 Bank details — the company account the buyer pays into, added to the proforma notes so it prints.
import Link from "next/link";
import { useState } from "react";
import { Button, Select, Skeleton } from "@/components/ui";
import { bankDetailsText, useCompanyBankAccounts, withBankDetails, type BankDetailsLabels } from "@/lib/api/sales-orders";
import { useSalesT } from "../shared";

export function BankDetailsPicker({ currency, notes, onNotes, disabled }: { currency: string; notes: string; onNotes: (notes: string) => void; disabled?: boolean }) {
  const t = useSalesT();
  const accounts = useCompanyBankAccounts(currency);
  const [picked, setPicked] = useState<string>("");
  const list = accounts.data ?? [];
  const chosen = list.find((a) => a.id === picked) ?? list[0];
  const labels: BankDetailsLabels = {
    heading: t("proforma.bank.heading"),
    bank: t("proforma.bank.bankName"),
    holder: t("proforma.bank.holder"),
    account: t("proforma.bank.accountNo"),
    iban: t("proforma.bank.iban"),
    swift: t("proforma.bank.swift"),
    routing: (type) => (type ? t("proforma.bank.routing", { type }) : t("proforma.bank.routingPlain")),
    intermediary: t("proforma.bank.intermediary"),
  };

  return (
    <div className="flex flex-col gap-2 rounded-control border border-hairline p-3" data-testid="pi-bank">
      <div className="flex flex-col">
        <span className="text-[12.5px] font-medium text-ink-2">{t("proforma.bank.title")}</span>
        <span className="text-[12px] text-ink-4">{t("proforma.bank.hint")}</span>
      </div>
      {accounts.isLoading ? (
        <Skeleton className="h-10 w-full" />
      ) : list.length === 0 ? (
        <p className="m-0 text-[12.5px] text-ink-3">
          {t("proforma.bank.none")}{" "}
          <Link href="/settings/bank-accounts" className="font-medium text-action hover:underline">
            {t("proforma.bank.settings")}
          </Link>
        </p>
      ) : (
        <>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <Select
              className="min-w-0 flex-1"
              label={t("proforma.bank.account")}
              labelHidden
              value={chosen?.id ?? ""}
              onChange={setPicked}
              disabled={disabled}
              options={list.map((a) => ({ value: a.id, label: t("proforma.bank.option", { label: a.label, currency: a.currency, bank: a.bank_name }) }))}
            />
            <Button disabled={disabled || !chosen} onClick={() => chosen && onNotes(withBankDetails(notes, bankDetailsText(chosen, labels), labels.heading))}>
              {t("proforma.bank.insert")}
            </Button>
          </div>
          {chosen && chosen.currency !== currency && <p className="m-0 text-[12px] text-warn-ink">{t("proforma.bank.otherCurrency", { currency })}</p>}
        </>
      )}
    </div>
  );
}
