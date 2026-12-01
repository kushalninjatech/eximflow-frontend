"use client";

import { useId, useState } from "react";
import { errorMessage } from "@/lib/api/core/errors";
import { useAddFromLibrary, useCreateRulePack, useRuleLibrary, type PackCountry, type RulePack } from "@/lib/api/rule-packs/legacy";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/combobox";
import { Dialog, Sheet } from "@/components/ui/overlay";
import { EmptyState, ErrorState, Skeleton, Tag } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { fieldClass } from "./rule-dialog";

export function NewPackDialog({ countries, onClose, onCreated }: { countries: PackCountry[]; onClose: () => void; onCreated: (p: RulePack) => void }) {
  const uid = useId();
  const [name, setName] = useState("");
  const [code, setCode] = useState(countries.find((c) => c.code !== "_global")?.code ?? "_global");
  const [description, setDescription] = useState("");
  const [scope, setScope] = useState("");
  const [touched, setTouched] = useState(false);
  const create = useCreateRulePack();
  const toast = useToast();
  const nameOk = name.trim().length > 0;
  return (
    <Dialog open onClose={onClose} title="New rule pack">
      <form
        noValidate
        className="flex flex-col gap-3.5 px-5 py-4"
        onSubmit={(e) => {
          e.preventDefault();
          setTouched(true);
          if (!nameOk) return;
          create.mutate(
            { name, country_code: code, description, scope: scope.split(",").map((s) => s.trim()).filter(Boolean) },
            {
              onSuccess: (p) => {
                toast(`${p.name} created · add its first rule`);
                onCreated(p);
              },
              onError: (err) => toast(errorMessage(err), { tone: "block" }),
            },
          );
        }}
      >
        <label className="flex flex-col gap-1.5 text-[12px] text-ink-4">
          Name
          <input className={fieldClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Basmati rice → EU" aria-invalid={touched && !nameOk} />
        </label>
        {touched && !nameOk && <p role="alert" className="-mt-2 m-0 text-[12.5px] text-block-ink">Give the pack a name.</p>}
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${uid}-country`} className="text-[12px] text-ink-4">
            Country pack
          </label>
          <Select
            id={`${uid}-country`}
            value={code}
            onChange={setCode}
            options={countries.map((c) => ({ value: c.code, label: c.name, hint: c.code === "_global" ? undefined : c.code }))}
            className="shell:h-9 max-shell:h-11"
          />
        </div>
        <label className="flex flex-col gap-1.5 text-[12px] text-ink-4">
          Applies when <span className="text-ink-5">· comma-separated, e.g. HS 1006, Destination EU, Sea FCL</span>
          <input className={fieldClass} value={scope} onChange={(e) => setScope(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1.5 text-[12px] text-ink-4">
          Description
          <input className={fieldClass} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={create.isPending}>{create.isPending ? "Creating…" : "Create pack"}</Button>
        </div>
      </form>
    </Dialog>
  );
}

export function LibrarySheet({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: (p: RulePack) => void }) {
  const q = useRuleLibrary(open);
  const add = useAddFromLibrary();
  const toast = useToast();
  return (
    <Sheet open={open} onClose={onClose} title="Rule pack library">
      <div className="flex flex-col gap-3 px-5 py-4">
        <p className="m-0 text-[13px] text-ink-3">Built-in packs, reviewed by people with each source cited. Add one, then adjust it to your lanes.</p>
        {q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : !q.data ? (
          [0, 1, 2].map((i) => <Skeleton key={i} className="h-[92px] rounded-card" />)
        ) : q.data.length === 0 ? (
          <EmptyState title="Nothing new in the library" />
        ) : (
          q.data.map((l) => (
            <article key={l.id} className="flex flex-col gap-2 rounded-card border border-hairline px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <Tag>{l.country.name}</Tag>
                <span className="text-[12px] text-ink-4">{l.rule_count} rules</span>
              </div>
              <h3 className="m-0 text-[14px] font-semibold">{l.name}</h3>
              <p className="m-0 text-[12.5px] text-ink-4">{l.description}</p>
              <div>
                {l.added ? (
                  <span className="text-[12.5px] font-medium text-ok-ink">Added to your packs</span>
                ) : (
                  <Button
                    size="sm"
                    variant="primary"
                    className="max-shell:h-11"
                    disabled={add.isPending}
                    onClick={() =>
                      add.mutate(l.id, {
                        onSuccess: (p) => {
                          toast(`${p.name} added to your packs`);
                          onAdded(p);
                        },
                        onError: (e) => toast(errorMessage(e), { tone: "block" }),
                      })
                    }
                  >
                    Add to my packs
                  </Button>
                )}
              </div>
            </article>
          ))
        )}
      </div>
    </Sheet>
  );
}
