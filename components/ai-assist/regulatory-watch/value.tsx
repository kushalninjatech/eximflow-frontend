"use client";

import { cn } from "@/lib/cn";
import { formatDate, formatDecimal, formatMoney } from "@/lib/format";
import { useT } from "@/lib/i18n";
import type { PackChangeProposal, ValueDiff } from "@/lib/api/regulatory-watch";
import { IconArrowRight } from "@/components/ui/icons";

type T = ReturnType<typeof useT<"purser">>;

/** A pack value as people read it: "1.20%", "9 months", "USD 2,500.00", a date, or the text itself. */
export function formatPackValue(t: T, p: Pick<PackChangeProposal, "value_type" | "unit">, v: string | null): string {
  if (v === null || v === "") return t("regwatch.noValue");
  switch (p.value_type) {
    case "percent":
      return `${formatDecimal(v)}%`;
    case "months":
      return t("regwatch.months", { count: Number(v) });
    case "days":
      return t("regwatch.days", { count: Number(v) });
    case "money":
      return p.unit ? formatMoney({ amount: v, currency: p.unit }) : formatDecimal(v);
    case "decimal":
      return p.unit ? `${formatDecimal(v)} ${p.unit}` : formatDecimal(v);
    case "date":
      return formatDate(v, { day: "numeric", month: "short", year: "numeric" });
    default:
      return v;
  }
}

function signed(t: T, p: Pick<PackChangeProposal, "value_type" | "unit">, delta: string): string {
  const neg = delta.startsWith("-");
  const abs = neg ? delta.slice(1) : delta;
  const body = p.value_type === "percent" ? formatDecimal(abs) : formatPackValue(t, p, abs);
  return `${neg ? "−" : "+"}${body}`;
}

/** The change in one line, for lists: "1.20% → 1.50% (+0.30, +25.0%)", "+ Phytosanitary certificate". */
export function DiffInline({ p, diff, className }: { p: PackChangeProposal; diff: ValueDiff; className?: string }) {
  const t = useT("purser");
  if (diff.kind === "numeric")
    return (
      <span className={cn("inline-flex flex-wrap items-center gap-x-1.5 text-[13px] tabular-nums", className)}>
        <span className="text-ink-4 line-through decoration-ink-5/60">{formatPackValue(t, p, diff.from)}</span>
        <IconArrowRight size={12} className="text-ink-5 rtl:-scale-x-100" />
        <span className="font-semibold text-ink">{formatPackValue(t, p, diff.to)}</span>
        {diff.delta && (
          <span className={cn("text-[12px]", diff.direction === "up" ? "text-warn-ink" : diff.direction === "down" ? "text-ok-ink" : "text-ink-4")}>
            ({signed(t, p, diff.delta)}
            {diff.pct ? `, ${diff.pct.startsWith("-") ? "−" : "+"}${formatDecimal(diff.pct.replace(/^-/, ""))}%` : ""})
          </span>
        )}
      </span>
    );
  if (diff.kind === "list")
    return (
      <span className={cn("inline-flex flex-wrap gap-1.5 text-[12.5px]", className)}>
        {diff.added.map((x) => (
          <span key={`a-${x}`} className="rounded-chip bg-ok-tint px-1.5 py-0.5 text-ok-ink">
            + {x}
          </span>
        ))}
        {diff.removed.map((x) => (
          <span key={`r-${x}`} className="rounded-chip bg-block-tint px-1.5 py-0.5 text-block-ink line-through">
            − {x}
          </span>
        ))}
        {!diff.added.length && !diff.removed.length && <span className="text-ink-4">{t("regwatch.noListChange")}</span>}
      </span>
    );
  const added = diff.parts.filter((x) => x.kind === "added").map((x) => x.text.trim()).filter(Boolean).join(" ");
  return <span className={cn("line-clamp-1 text-[13px] text-ink-3", className)}>{added ? t("regwatch.textAdds", { text: added }) : t("regwatch.textChanged")}</span>;
}

/** The full change for the drawer: now and proposed side by side, the list rows, or a word diff. */
export function DiffFull({ p, diff }: { p: PackChangeProposal; diff: ValueDiff }) {
  const t = useT("purser");
  if (diff.kind === "numeric")
    return (
      <div className="grid grid-cols-[1fr_auto_1fr] items-stretch gap-3">
        <div className="rounded-card border border-line bg-subtle px-4 py-3">
          <p className="m-0 text-[12px] text-ink-4">{t("regwatch.current")}</p>
          <p className="m-0 mt-1 text-[20px] font-semibold tabular-nums text-ink-3">{formatPackValue(t, p, diff.from)}</p>
        </div>
        <span className="flex items-center text-ink-5">
          <IconArrowRight size={16} className="rtl:-scale-x-100" />
        </span>
        <div className="rounded-card border border-action-line bg-action-tint/50 px-4 py-3">
          <p className="m-0 text-[12px] text-ink-4">{t("regwatch.proposed")}</p>
          <p className="m-0 mt-1 text-[20px] font-semibold tabular-nums text-ink">{formatPackValue(t, p, diff.to)}</p>
          {diff.delta && (
            <p className={cn("m-0 mt-0.5 text-[12px] tabular-nums", diff.direction === "up" ? "text-warn-ink" : "text-ok-ink")}>
              {signed(t, p, diff.delta)}
              {diff.pct ? ` · ${diff.pct.startsWith("-") ? "−" : "+"}${formatDecimal(diff.pct.replace(/^-/, ""))}%` : ""}
            </p>
          )}
        </div>
      </div>
    );
  if (diff.kind === "list")
    return (
      <ul className="m-0 flex list-none flex-col divide-y divide-line-soft overflow-hidden rounded-card border border-line p-0 text-[13px]">
        {diff.kept.map((x) => (
          <li key={`k-${x}`} className="flex items-center gap-2 px-3 py-2 text-ink-3">
            <span aria-hidden="true" className="w-3 text-center text-ink-5">·</span>
            {x}
          </li>
        ))}
        {diff.added.map((x) => (
          <li key={`a-${x}`} className="flex items-center gap-2 bg-ok-tint px-3 py-2 font-medium text-ok-ink">
            <span aria-hidden="true" className="w-3 text-center">+</span>
            <span className="sr-only">{t("regwatch.added")}</span>
            {x}
          </li>
        ))}
        {diff.removed.map((x) => (
          <li key={`r-${x}`} className="flex items-center gap-2 bg-block-tint px-3 py-2 text-block-ink line-through">
            <span aria-hidden="true" className="w-3 text-center no-underline">−</span>
            <span className="sr-only">{t("regwatch.removed")}</span>
            {x}
          </li>
        ))}
      </ul>
    );
  return (
    <p className="m-0 rounded-card border border-line px-4 py-3 text-[13.5px] leading-[22px] text-ink-2">
      {diff.parts.map((x, i) =>
        x.kind === "same" ? (
          <span key={i}>{x.text}</span>
        ) : x.kind === "added" ? (
          <ins key={i} className="rounded-[3px] bg-ok-tint px-0.5 text-ok-ink no-underline">
            {x.text}
          </ins>
        ) : (
          <del key={i} className="rounded-[3px] bg-block-tint px-0.5 text-block-ink">
            {x.text}
          </del>
        ),
      )}
    </p>
  );
}
