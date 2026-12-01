"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { CARGO_CLASSES, INCOTERMS, ORIGIN_PORTS, PAYMENT_TERMS, PORTS, useCreateShipment } from "@/lib/api/shipments";
import { errorMessage } from "@/lib/api/core/errors";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlay";
import { useToast } from "@/components/ui/toast";

const field = "h-9 w-full rounded-control border border-control bg-white px-2.5 text-[13.5px] text-ink outline-none focus:border-action max-md:h-11";

function Field({ label, error, children, htmlFor, hint }: { label: string; error?: string; children: ReactNode; htmlFor: string; hint?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-[12.5px] font-medium text-ink-2">
        {label}
        {hint && <span className="ml-1 font-normal text-ink-4">{hint}</span>}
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

const DEST_PORTS = Object.keys(PORTS).filter((c) => !ORIGIN_PORTS.includes(c));

export function NewShipmentDialog({ open, onClose, customers }: { open: boolean; onClose: () => void; customers: string[] }) {
  return (
    <Dialog open={open} onClose={onClose} title="New shipment">
      {open && <NewShipmentForm onClose={onClose} customers={customers} />}
    </Dialog>
  );
}

function NewShipmentForm({ onClose, customers }: { onClose: () => void; customers: string[] }) {
  const id = useId();
  const router = useRouter();
  const toast = useToast();
  const create = useCreateShipment();
  const [v, setV] = useState({ customer: "", cargo: "", cargo_class: "Chemicals", pol: "INNSA", pod: "DEHAM", incoterm: "FOB", payment_terms: "CAD", value: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!v.customer.trim()) errs.customer = "Add the buyer for this shipment.";
    if (!v.cargo.trim()) errs.cargo = "Describe the cargo, e.g. “Ethyl acetate, 80 drums”.";
    if (v.value && !/^\d+(\.\d{1,2})?$/.test(v.value.replace(/,/g, ""))) errs.value = "Use a plain amount, e.g. 96400.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    create.mutate(
      {
        customer: v.customer.trim(),
        cargo: v.cargo.trim(),
        cargo_class: v.cargo_class,
        pol: v.pol,
        pod: v.pod,
        incoterm: v.incoterm,
        payment_terms: v.payment_terms,
        value: v.value ? { amount: v.value.replace(/,/g, ""), currency: "USD" } : undefined,
      },
      {
        onSuccess: (s) => {
          toast(`${s.ref} created · plan and documents are ready`);
          router.push(`/shipments/${s.id}`);
        },
      },
    );
  };

  const desc = (k: string) => (errors[k] ? `${id}-${k}-err` : undefined);

  return (
    <form onSubmit={submit} noValidate className="flex flex-col">
      <div className="grid grid-cols-1 gap-3.5 px-5 py-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Customer" htmlFor={`${id}-customer`} error={errors.customer}>
            <input id={`${id}-customer`} list={`${id}-customers`} className={field} value={v.customer} onChange={set("customer")} autoFocus aria-invalid={!!errors.customer} aria-describedby={desc("customer")} placeholder="Start typing a buyer" />
            <datalist id={`${id}-customers`}>
              {customers.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Cargo" htmlFor={`${id}-cargo`} error={errors.cargo}>
            <input id={`${id}-cargo`} className={field} value={v.cargo} onChange={set("cargo")} aria-invalid={!!errors.cargo} aria-describedby={desc("cargo")} placeholder="Product, quantity and packing" />
          </Field>
        </div>
        <Field label="Cargo class" htmlFor={`${id}-class`}>
          <select id={`${id}-class`} className={field} value={v.cargo_class} onChange={set("cargo_class")}>
            {CARGO_CLASSES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Order value" hint="USD, optional" htmlFor={`${id}-value`} error={errors.value}>
          <input id={`${id}-value`} inputMode="decimal" className={`${field} mono`} value={v.value} onChange={set("value")} aria-invalid={!!errors.value} aria-describedby={desc("value")} placeholder="96400" />
        </Field>
        <Field label="Port of loading" htmlFor={`${id}-pol`}>
          <select id={`${id}-pol`} className={field} value={v.pol} onChange={set("pol")}>
            {ORIGIN_PORTS.map((c) => (
              <option key={c} value={c}>
                {c} · {PORTS[c].name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Port of discharge" htmlFor={`${id}-pod`}>
          <select id={`${id}-pod`} className={field} value={v.pod} onChange={set("pod")}>
            {DEST_PORTS.map((c) => (
              <option key={c} value={c}>
                {c} · {PORTS[c].name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Incoterm" htmlFor={`${id}-inco`}>
          <select id={`${id}-inco`} className={field} value={v.incoterm} onChange={set("incoterm")}>
            {INCOTERMS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Payment terms" htmlFor={`${id}-terms`}>
          <select id={`${id}-terms`} className={field} value={v.payment_terms} onChange={set("payment_terms")}>
            {PAYMENT_TERMS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <p className="m-0 text-[12.5px] text-ink-4 sm:col-span-2">Required documents come from your rule packs for this cargo, destination and payment terms.</p>
        {create.isError && (
          <p role="alert" className="m-0 text-[12.5px] text-block-ink sm:col-span-2">
            {errorMessage(create.error)}
          </p>
        )}
      </div>
      <div className="flex justify-end gap-2 border-t border-line-soft px-5 py-3">
        <Button type="button" onClick={onClose} className="max-md:h-11">
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={create.isPending} className="max-md:h-11">
          {create.isPending ? "Creating…" : "Create shipment"}
        </Button>
      </div>
    </form>
  );
}
