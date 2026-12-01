"use client";

import { useRouter } from "next/navigation";
import { useId, useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  CARGO_CLASSES,
  DG_CLASSES,
  INCOTERMS,
  INCOTERM_INFO,
  PAYMENT_TERMS,
  PAYMENT_TERM_INFO,
  PORTS,
  requiredDocuments,
  transitDays,
  useCreateShipment,
  useShipments,
} from "@/lib/api/shipments/legacy";
import { errorMessage } from "@/lib/api/core/errors";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Combobox, Select, type Option } from "@/components/ui/combobox";
import { Dialog } from "@/components/ui/overlay";
import { useToast } from "@/components/ui/toast";

const INPUT =
  "h-10 w-full rounded-control border bg-white px-3 text-[13.5px] text-ink outline-none transition-colors placeholder:text-ink-5 focus:border-action focus:shadow-[0_0_0_3px_rgb(22_115_200/0.12)] max-md:h-11";
const CURRENCY = "USD";

const regionName = (() => {
  try {
    const names = new Intl.DisplayNames(["en"], { type: "region" });
    return (code: string) => names.of(code) ?? code;
  } catch {
    return (code: string) => code;
  }
})();

/** "Nhava Sheva, IN" → { city: "Nhava Sheva", country: "India" } */
function portParts(code: string) {
  const name = PORTS[code]?.name ?? code;
  const [city, cc = code.slice(0, 2)] = name.split(", ");
  return { city, cc, country: regionName(cc) };
}

const PORT_OPTIONS: Option[] = Object.keys(PORTS)
  .map((code) => {
    const p = portParts(code);
    return { value: code, label: p.city, hint: code, group: p.country, keywords: `${p.country} ${p.cc}` };
  })
  .sort((a, b) => (a.group === "India" ? -1 : 0) - (b.group === "India" ? -1 : 0) || a.group!.localeCompare(b.group!) || a.label.localeCompare(b.label));

const INCOTERM_OPTIONS: Option[] = INCOTERMS.map((c) => ({ value: c, label: `${c} · ${INCOTERM_INFO[c] ?? ""}` }));
const TERMS_OPTIONS: Option[] = PAYMENT_TERMS.map((c) => ({ value: c, label: `${c} · ${PAYMENT_TERM_INFO[c] ?? ""}` }));
const DG_OPTIONS: Option[] = DG_CLASSES.map((c) => ({ value: c.value, label: `Class ${c.value} · ${c.label}` }));

/** Field order, so the first invalid one gets focus. */
const ORDER = ["customer", "cargo", "un", "dg_class", "pol", "pod", "value"] as const;
type ErrKey = (typeof ORDER)[number];

export function NewShipmentDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="New shipment"
      className="w-[min(680px,calc(100vw-24px))] max-md:m-0 max-md:h-dvh max-md:max-h-none max-md:w-screen max-md:max-w-none max-md:rounded-none max-md:border-0"
    >
      {open && <NewShipmentForm onClose={onClose} />}
    </Dialog>
  );
}

function Section({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <fieldset className={cn("m-0 flex min-w-0 flex-col gap-3.5 border-0 border-t border-line-soft px-5 py-4 first:border-t-0", className)}>
      <legend className="float-left mb-0.5 w-full p-0 text-[11.5px] font-medium uppercase tracking-[0.05em] text-ink-4">{title}</legend>
      {children}
    </fieldset>
  );
}

function Field({ label, htmlFor, error, hint, children, className }: { label: string; htmlFor: string; error?: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-[12.5px] font-medium text-ink-2">
        {label}
        {hint && (
          <>
            {" "}
            <span className="ml-1 font-normal text-ink-4">{hint}</span>
          </>
        )}
      </label>
      {children}
      {error && (
        <span id={`${htmlFor}-err`} className="text-[12px] text-block-ink">
          {error}
        </span>
      )}
    </div>
  );
}

function NewShipmentForm({ onClose }: { onClose: () => void }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const fid = (k: string) => `ns-${id}-${k}`;
  const router = useRouter();
  const toast = useToast();
  const create = useCreateShipment();
  // Every active shipment, grouped by customer: the buyers we already ship to, with their destination country.
  const all = useShipments({}, "customer");

  const [v, setV] = useState({
    customer: "",
    cargo: "",
    cargo_class: "Chemicals",
    dg: false,
    un: "",
    dg_class: "",
    pol: "INNSA",
    pod: "DEHAM",
    incoterm: "FOB",
    payment_terms: "CAD",
    value: "",
  });
  const [added, setAdded] = useState<string[]>([]);
  const [errors, setErrors] = useState<Partial<Record<ErrKey, string>>>({});
  const set = <K extends keyof typeof v>(k: K, val: (typeof v)[K]) => {
    setV((s) => ({ ...s, [k]: val }));
    if (errors[k as ErrKey]) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const buyers = useMemo<Option[]>(() => {
    const seen = (all.data?.groups ?? []).map((g) => {
      const cc = g.items[0]?.pod.slice(0, 2);
      return { value: g.key, label: g.label, hint: cc ? regionName(cc) : undefined };
    });
    return [...added.filter((a) => !seen.some((o) => o.value === a)).map((a) => ({ value: a, label: a, hint: "New buyer" })), ...seen];
  }, [all.data, added]);

  const rules = requiredDocuments({ cargo_class: v.cargo_class, dg: v.dg, pod: v.pod, incoterm: v.incoterm, payment_terms: v.payment_terms });
  const transit = v.pol && v.pod && v.pol !== v.pod ? transitDays(v.pol, v.pod) : null;
  const amount = v.value.replace(/[,\s]/g, "");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const errs: Partial<Record<ErrKey, string>> = {};
    if (!v.customer.trim()) errs.customer = "Pick the buyer for this shipment, or add a new one.";
    if (!v.cargo.trim()) errs.cargo = "Describe the cargo, e.g. “Ethyl acetate, 80 drums”.";
    if (v.dg && !/^\d{4}$/.test(v.un.trim())) errs.un = "A UN number is 4 digits, e.g. 1173.";
    if (v.dg && !v.dg_class) errs.dg_class = "Pick the IMDG class.";
    if (!v.pol) errs.pol = "Pick the port of loading.";
    if (!v.pod) errs.pod = "Pick the port of discharge.";
    else if (v.pod === v.pol) errs.pod = "Origin and destination are the same port.";
    if (amount && !/^\d{1,15}(\.\d{1,2})?$/.test(amount)) errs.value = "Use a plain amount, e.g. 96400 or 96400.50.";
    setErrors(errs);
    const first = ORDER.find((k) => errs[k]);
    if (first) {
      document.getElementById(fid(first))?.focus();
      return;
    }
    create.mutate(
      {
        customer: v.customer.trim(),
        cargo: v.cargo.trim(),
        cargo_class: v.cargo_class,
        pol: v.pol,
        pod: v.pod,
        incoterm: v.incoterm,
        payment_terms: v.payment_terms,
        value: amount ? { amount, currency: CURRENCY } : undefined,
        dg: v.dg ? { un: v.un.trim(), class: v.dg_class } : null,
      },
      {
        onSuccess: (s) => {
          toast(`${s.ref} created · plan and documents are ready`);
          router.push(`/shipments/${s.id}`);
        },
      },
    );
  };

  const described = (k: ErrKey) => (errors[k] ? `${fid(k)}-err` : undefined);

  return (
    <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col max-md:min-h-[calc(100dvh-57px)]">
      <div className="flex flex-1 flex-col">
        <Section title="Buyer and cargo">
          <Field label="Customer" htmlFor={fid("customer")} error={errors.customer}>
            <Combobox
              id={fid("customer")}
              value={v.customer}
              onChange={(val) => set("customer", val)}
              options={buyers}
              placeholder="Search your buyers"
              emptyText={all.isLoading ? "Loading buyers…" : "No buyer by that name"}
              invalid={!!errors.customer}
              describedBy={described("customer")}
              create={{
                label: (q) => `Add new buyer “${q}”`,
                onCreate: (q) => {
                  setAdded((a) => [q, ...a]);
                  set("customer", q);
                },
              }}
            />
          </Field>
          <Field label="Cargo" htmlFor={fid("cargo")} error={errors.cargo}>
            <input
              id={fid("cargo")}
              className={cn(INPUT, errors.cargo ? "border-block" : "border-control")}
              value={v.cargo}
              onChange={(e) => set("cargo", e.target.value)}
              aria-invalid={!!errors.cargo || undefined}
              aria-describedby={described("cargo")}
              placeholder="Product, quantity and packing"
              autoComplete="off"
            />
          </Field>
          <div className="flex min-w-0 flex-col gap-2">
            <span id={fid("class-label")} className="text-[12.5px] font-medium text-ink-2">
              Cargo class
            </span>
            <div role="radiogroup" aria-labelledby={fid("class-label")} className="flex flex-wrap gap-1.5">
              {CARGO_CLASSES.map((c) => {
                const on = v.cargo_class === c;
                return (
                  <label
                    key={c}
                    className={cn(
                      "press inline-flex h-8 cursor-pointer items-center rounded-full border px-3 text-[13px] transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-action max-md:h-11 max-md:px-4",
                      on ? "border-[#b9ddf4] bg-action-tint font-medium text-action" : "border-control bg-white text-ink-2 hover:bg-subtle",
                    )}
                  >
                    <input type="radio" name={fid("class")} value={c} checked={on} onChange={() => set("cargo_class", c)} className="sr-only" />
                    {c}
                  </label>
                );
              })}
            </div>
          </div>
          <div className={cn("rounded-card border transition-colors", v.dg ? "border-control bg-subtle" : "border-line-soft")}>
            <button
              type="button"
              role="switch"
              aria-checked={v.dg}
              onClick={() => set("dg", !v.dg)}
              className="flex min-h-12 w-full items-center gap-3 px-3.5 py-2.5 text-left"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-[13.5px] font-medium text-ink">Dangerous goods</span>
                <span className="text-[12.5px] text-ink-4">Adds the DG declaration and SDS to the document list</span>
              </span>
              <span aria-hidden="true" className={cn("relative h-5 w-[34px] shrink-0 rounded-[10px] transition-colors", v.dg ? "bg-action" : "bg-ink-6")}>
                <span className={cn("absolute left-0.5 top-0.5 size-4 rounded-full bg-white transition-transform", v.dg && "translate-x-3.5")} />
              </span>
            </button>
            {v.dg && (
              <div className="grid grid-cols-1 gap-3.5 border-t border-line-soft px-3.5 pb-3.5 pt-3 sm:grid-cols-[150px_1fr]">
                <Field label="UN number" htmlFor={fid("un")} error={errors.un}>
                  <div className={cn("flex h-10 items-center rounded-control border bg-white focus-within:border-action focus-within:shadow-[0_0_0_3px_rgb(22_115_200/0.12)] max-md:h-11", errors.un ? "border-block" : "border-control")}>
                    <span className="mono pl-3 pr-1 text-[13px] text-ink-4" aria-hidden="true">
                      UN
                    </span>
                    <input
                      id={fid("un")}
                      inputMode="numeric"
                      maxLength={4}
                      value={v.un}
                      onChange={(e) => set("un", e.target.value.replace(/\D/g, ""))}
                      aria-invalid={!!errors.un || undefined}
                      aria-describedby={described("un")}
                      placeholder="1173"
                      autoComplete="off"
                      className="mono h-full min-w-0 flex-1 rounded-control border-0 bg-transparent pr-3 text-[13.5px] text-ink outline-none placeholder:text-ink-5"
                    />
                  </div>
                </Field>
                <Field label="IMDG class" htmlFor={fid("dg_class")} error={errors.dg_class}>
                  <Select id={fid("dg_class")} value={v.dg_class} onChange={(val) => set("dg_class", val)} options={DG_OPTIONS} placeholder="Choose a class" invalid={!!errors.dg_class} describedBy={described("dg_class")} />
                </Field>
              </div>
            )}
          </div>
        </Section>

        <Section title="Route">
          <div className="grid grid-cols-1 items-start gap-x-2 gap-y-1 sm:grid-cols-[1fr_auto_1fr]">
            <Field label="Port of loading" htmlFor={fid("pol")} error={errors.pol}>
              <Combobox id={fid("pol")} value={v.pol} onChange={(val) => set("pol", val)} options={PORT_OPTIONS} placeholder="Code, city or country" invalid={!!errors.pol} describedBy={described("pol")} />
            </Field>
            <button
              type="button"
              onClick={() => setV((s) => ({ ...s, pol: s.pod, pod: s.pol }))}
              aria-label="Swap loading and discharge ports"
              title="Swap ports"
              className="press relative z-10 flex size-10 items-center justify-center justify-self-end rounded-full border border-control bg-white text-ink-3 hover:bg-subtle hover:text-ink max-sm:-mb-6 max-sm:-mt-1 max-sm:size-11 max-sm:rotate-90 sm:mt-[25px]"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 8h16M16 4l4 4-4 4M20 16H4M8 12l-4 4 4 4" />
              </svg>
            </button>
            <Field label="Port of discharge" htmlFor={fid("pod")} error={errors.pod}>
              <Combobox id={fid("pod")} value={v.pod} onChange={(val) => set("pod", val)} options={PORT_OPTIONS} placeholder="Code, city or country" invalid={!!errors.pod} describedBy={described("pod")} />
            </Field>
          </div>
          {transit && (
            <p className="m-0 text-[12.5px] text-ink-4">
              <span className="mono text-ink-3">
                {v.pol} → {v.pod}
              </span>{" "}
              · about {transit} days at sea
            </p>
          )}
        </Section>

        <Section title="Terms and value">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Field label="Incoterm" htmlFor={fid("incoterm")}>
              <Select id={fid("incoterm")} value={v.incoterm} onChange={(val) => set("incoterm", val)} options={INCOTERM_OPTIONS} />
            </Field>
            <Field label="Payment terms" htmlFor={fid("terms")}>
              <Select id={fid("terms")} value={v.payment_terms} onChange={(val) => set("payment_terms", val)} options={TERMS_OPTIONS} />
            </Field>
            <Field label="Order value" hint="Optional" htmlFor={fid("value")} error={errors.value}>
              <div className={cn("flex h-10 items-center rounded-control border bg-white focus-within:border-action focus-within:shadow-[0_0_0_3px_rgb(22_115_200/0.12)] max-md:h-11", errors.value ? "border-block" : "border-control")}>
                <span className="mono flex h-full items-center border-r border-line-soft px-3 text-[12.5px] font-medium text-ink-3">{CURRENCY}</span>
                <input
                  id={fid("value")}
                  inputMode="decimal"
                  value={v.value}
                  onChange={(e) => set("value", e.target.value)}
                  aria-invalid={!!errors.value || undefined}
                  aria-describedby={described("value")}
                  placeholder="96,400.00"
                  autoComplete="off"
                  className="mono h-full min-w-0 flex-1 rounded-control border-0 bg-transparent px-3 text-right text-[13.5px] text-ink outline-none placeholder:text-ink-5"
                />
              </div>
            </Field>
          </div>
        </Section>
      </div>

      <div className="sticky bottom-0 flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-line-soft bg-white px-5 py-3 max-md:pb-[max(12px,env(safe-area-inset-bottom))]">
        <p className="m-0 min-w-0 flex-[1_1_240px] text-[12.5px] leading-[1.45] text-ink-3" aria-live="polite">
          Rule packs will require{" "}
          <strong className="font-semibold text-ink" title={rules.names.join(", ")}>
            {rules.count} documents
          </strong>{" "}
          for this lane <span className="text-ink-4">· {rules.rule_pack}</span>
        </p>
        {create.isError && (
          <p role="alert" className="m-0 w-full text-[12.5px] text-block-ink">
            {errorMessage(create.error)}
          </p>
        )}
        <div className="flex gap-2 max-md:w-full">
          <Button type="button" onClick={onClose} className="max-md:h-11 max-md:flex-1">
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={create.isPending} className="max-md:h-11 max-md:flex-[2]">
            {create.isPending ? "Creating…" : "Create shipment"}
          </Button>
        </div>
      </div>
    </form>
  );
}
