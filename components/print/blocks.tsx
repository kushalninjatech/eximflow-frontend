/**
 * Building blocks every printed document shares: letterhead, party and reference grids, totals with the amount in
 * words, declarations, terms, bank details and the signature with the company seal. All wording through the
 * document-language context (`ctx.t`), all numbers through its exact formatters.
 */
import type { ReactNode } from "react";
import type { DocContext } from "@/lib/print/i18n";
import { letterheadIds } from "@/lib/print/packs";
import type { Address, BankDetails, Declaration, Issuer, PrintParty, Signatory, TaxId } from "@/lib/print/types";

export function addressLines(a: Address, ctx: DocContext): string[] {
  const cityLine = [a.postcode, a.city, a.region].filter(Boolean).join(" ");
  return [...a.lines, cityLine, ctx.country(a.country)].filter(Boolean);
}

function Ids({ ids, className }: { ids?: TaxId[]; className: string }) {
  if (!ids?.length) return null;
  return (
    <div className={className}>
      {ids.map((id) => (
        <span key={id.scheme + id.value}>
          <b>{id.scheme}</b>
          <span className="pr-mono">{id.value}</span>
          {"  "}
        </span>
      ))}
    </div>
  );
}

export function Letterhead({ issuer, title, subtitle, number, date, ctx, extra }: { issuer: Issuer; title: string; subtitle?: string; number: string; date: string; ctx: DocContext; extra?: { label: string; value: ReactNode }[] }) {
  const ids = letterheadIds(issuer.pack, issuer.taxIds);
  return (
    <header className="pr-lh">
      <div className="pr-lh-co">
        <div className="pr-mark" aria-hidden="true">
          {issuer.monogram}
        </div>
        <div style={{ minWidth: 0 }}>
          <div className="pr-co-name">{issuer.name}</div>
          <div className="pr-co-addr">
            {addressLines(issuer.address, ctx).join(" · ")}
            {(issuer.contact?.phone || issuer.contact?.email || issuer.website) && (
              <>
                <br />
                {[issuer.contact?.phone, issuer.contact?.email, issuer.website].filter(Boolean).join(" · ")}
              </>
            )}
          </div>
          {ids.length > 0 && (
            <div className="pr-co-ids">
              {ids.map((id) => (
                <span key={id.scheme}>
                  <b>{id.scheme}</b>
                  <span className="pr-mono">{id.value}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="pr-lh-doc">
        <h1 className="pr-title">{title}</h1>
        {subtitle && <div className="pr-subtitle">{subtitle}</div>}
        <dl className="pr-docno">
          <dt>{ctx.t("doc.label.number")}</dt>
          <dd className="pr-mono">{number}</dd>
          <dt>{ctx.t("doc.label.date")}</dt>
          <dd>{ctx.date(date)}</dd>
          {extra?.map((e) => (
            <Fragment2 key={e.label} label={e.label} value={e.value} />
          ))}
        </dl>
      </div>
    </header>
  );
}

function Fragment2({ label, value }: { label: string; value: ReactNode }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </>
  );
}

/** A captioned cell in a bordered grid. */
export function Cell({ label, children, span, className }: { label?: ReactNode; children: ReactNode; span?: 2 | 3 | "all"; className?: string }) {
  const spanClass = span === "all" ? "pr-span-all" : span ? `pr-span-${span}` : "";
  return (
    <div className={["pr-cell", spanClass, className].filter(Boolean).join(" ")}>
      {label && <span className="pr-cap">{label}</span>}
      {children}
    </div>
  );
}

export function Grid({ cols, children, flush }: { cols: 1 | 2 | 3 | 4 | 5 | 6; children: ReactNode; flush?: boolean }) {
  const grid = <div className={`pr-grid pr-grid-${cols}`}>{children}</div>;
  return flush ? grid : <div className="pr-block">{grid}</div>;
}

export function PartyBody({ party, ctx, compact }: { party: PrintParty; ctx: DocContext; compact?: boolean }) {
  const lines = addressLines(party.address, ctx);
  return (
    <>
      <div className="pr-party-name">{party.name}</div>
      <div className="pr-party-lines">{compact ? lines.join(", ") : lines.map((l, i) => <div key={i}>{l}</div>)}</div>
      {party.contact && (party.contact.name || party.contact.phone || party.contact.email) && (
        <div className="pr-party-ids">{[party.contact.name, party.contact.phone, party.contact.email].filter(Boolean).join(" · ")}</div>
      )}
      <Ids ids={party.taxIds} className="pr-party-ids" />
    </>
  );
}

export function KV({ children, mono }: { children: ReactNode; mono?: boolean }) {
  return <div className={mono ? "pr-kv pr-mono" : "pr-kv"}>{children || "—"}</div>;
}

export interface TotalRow {
  label: ReactNode;
  value: string;
  grand?: boolean;
}

/** Totals table on the end side, amount in words on the start side. */
export function TotalsBlock({ rows, currency, words, ctx, aside }: { rows: TotalRow[]; currency: string; words?: string; ctx: DocContext; aside?: ReactNode }) {
  return (
    <div className="pr-block">
      <div className="pr-sum">
        <div>
          {words && (
            <>
              <span className="pr-cap">{ctx.t("doc.label.amountInWords")}</span>
              <div className="pr-words" data-testid="amount-in-words">
                {words}
              </div>
            </>
          )}
          {aside}
        </div>
        <table className="pr-totals">
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className={r.grand ? "pr-grand" : undefined}>
                <td>{r.label}</td>
                <td>
                  <span className="pr-num" data-testid={r.grand ? "grand-total" : undefined}>
                    {ctx.amount(r.value, currency, { parens: false })}
                  </span>
                  <span className="pr-ccy">{currency}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function Section({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="pr-block">
      <span className="pr-cap">{label}</span>
      {children}
    </div>
  );
}

export function Declarations({ items, ctx, label }: { items: Declaration[]; ctx: DocContext; label?: string }) {
  if (!items.length) return null;
  return (
    <Section label={label ?? ctx.t("doc.label.declarations")}>
      <ol className="pr-list" data-testid="declarations">
        {items.map((d) => (
          <li key={d.code} data-code={d.code}>
            <span>{ctx.t(`decl.${d.code}`, d.params)}</span>
          </li>
        ))}
      </ol>
    </Section>
  );
}

export function TextList({ label, items }: { label: ReactNode; items: ReactNode[] }) {
  if (!items.length) return null;
  return (
    <Section label={label}>
      <ol className="pr-list">
        {items.map((d, i) => (
          <li key={i}>
            <span>{d}</span>
          </li>
        ))}
      </ol>
    </Section>
  );
}

export function BankBlock({ bank, ctx, label }: { bank: BankDetails; ctx: DocContext; label?: string }) {
  return (
    <Section label={label ?? ctx.t("doc.label.bankDetails")}>
      <div className="pr-grid pr-grid-3">
        <Cell label={ctx.t("doc.bank.beneficiary")}>
          <KV>{bank.beneficiary}</KV>
        </Cell>
        <Cell label={ctx.t("doc.bank.bank")}>
          <KV>{bank.bankName}</KV>
          <div className="pr-small pr-muted">{bank.bankAddress}</div>
        </Cell>
        <Cell label={bank.iban ? ctx.t("doc.bank.iban") : ctx.t("doc.bank.account")}>
          <KV mono>{bank.iban ?? bank.account}</KV>
        </Cell>
        <Cell label={ctx.t("doc.bank.swift")}>
          <KV mono>{bank.swift}</KV>
        </Cell>
        <Cell label={bank.routing?.scheme ?? ctx.t("doc.bank.routing")}>
          <KV mono>{bank.routing?.value}</KV>
        </Cell>
        <Cell label={ctx.t("doc.bank.intermediary")}>
          {bank.intermediary ? (
            <>
              <KV>{bank.intermediary.bankName}</KV>
              <div className="pr-small pr-mono">{[bank.intermediary.swift, bank.intermediary.account].filter(Boolean).join(" · ")}</div>
            </>
          ) : (
            <KV>—</KV>
          )}
        </Cell>
      </div>
    </Section>
  );
}

/** Signature line with the company seal; `left` takes notes or a second signatory. */
export function SignatureBlock({ signatory, issuer, ctx, left, label }: { signatory: Signatory; issuer: Issuer; ctx: DocContext; left?: ReactNode; label?: string }) {
  const company = signatory.forCompany ?? issuer.name;
  return (
    <div className="pr-block" style={{ paddingTop: "6mm" }}>
      <div className="pr-sign">
        <div>{left}</div>
        <div className="pr-sign-box">
          <div className="pr-sign-for">{label ?? ctx.t("doc.sign.for", { company })}</div>
          <div className="pr-sign-area">
            <span className="pr-sig-script" aria-hidden="true">
              {signatory.name}
            </span>
            {signatory.seal && (
              <span className="pr-seal" aria-label={ctx.t("doc.sign.seal")}>
                <span>
                  <b>{issuer.monogram}</b>
                  {issuer.name.split(/\s+/)[0]}
                </span>
              </span>
            )}
          </div>
          <div className="pr-sign-name">{signatory.name}</div>
          <div className="pr-sign-meta">{signatory.title}</div>
          <div className="pr-sign-meta">
            {ctx.t("doc.sign.placeDate", { place: signatory.place, date: ctx.date(signatory.date) })}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Paragraphs of statement text (letters, certificates). */
export function Statement({ children }: { children: ReactNode }) {
  return <div className="pr-block pr-statement">{children}</div>;
}
