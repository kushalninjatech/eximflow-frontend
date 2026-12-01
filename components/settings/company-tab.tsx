"use client";

import { useState, type FormEvent } from "react";
import { errorMessage } from "@/lib/api/core";
import { useCountryPacks, useTenant, useUpdateTenant, type CountryPack, type Tenant } from "@/lib/api/settings";
import { CURRENCIES } from "@/lib/api/settings/fixtures";
import { Card, ErrorState, Skeleton } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { CompanyFields, companyValuesFrom, validateCompany, type CompanyValues } from "./company-fields";
import { Field, SaveBar, SectionHead, Select } from "./form";

export function CompanyTab() {
  const tenant = useTenant();
  const packs = useCountryPacks();
  const err = tenant.error ?? packs.error;

  return (
    <section className="flex flex-col gap-4">
      <SectionHead title="Company" description="These details appear on every document you generate." />
      {err ? (
        <ErrorState error={err} onRetry={() => { tenant.refetch(); packs.refetch(); }} />
      ) : !tenant.data || !packs.data ? (
        <Card className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </Card>
      ) : (
        <CompanyForm key={tenant.dataUpdatedAt} tenant={tenant.data} packs={packs.data} />
      )}
    </section>
  );
}

interface Regional {
  base_currency: string;
  time_zone: string;
}

function CompanyForm({ tenant, packs }: { tenant: Tenant; packs: CountryPack[] }) {
  const toast = useToast();
  const save = useUpdateTenant();
  const initial = companyValuesFrom(tenant);
  const initialRegional: Regional = { base_currency: tenant.base_currency, time_zone: tenant.time_zone };
  const [values, setValues] = useState<CompanyValues>(initial);
  const [regional, setRegional] = useState<Regional>(initialRegional);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const dirty = JSON.stringify(values) !== JSON.stringify(initial) || JSON.stringify(regional) !== JSON.stringify(initialRegional);
  const zones = Array.from(new Set([...packs.map((p) => p.time_zone), "UTC"]));

  const onChange = (next: CompanyValues) => {
    if (next.country !== values.country) {
      const pack = packs.find((p) => p.code === next.country);
      if (pack) setRegional((r) => ({ ...r, time_zone: pack.time_zone }));
    }
    setValues(next);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const res = validateCompany(values, packs.find((p) => p.code === values.country));
    if (!res.ok) {
      setErrors(res.errors);
      toast("Check the highlighted fields", { tone: "block" });
      return;
    }
    setErrors({});
    save.mutate(
      { ...res.patch, ...regional },
      {
        onSuccess: () => toast("Company details saved"),
        onError: (error) => toast(errorMessage(error), { tone: "block" }),
      },
    );
  };

  return (
    <form noValidate onSubmit={onSubmit}>
      <Card className="flex flex-col gap-5 p-4 md:p-5">
        <CompanyFields values={values} onChange={onChange} errors={errors} packs={packs} />
        <div className="flex flex-col gap-3 border-t border-line-soft pt-4">
          <h3 className="m-0 text-[14px] font-semibold">Regional</h3>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))] gap-3.5">
            <Field label="Base currency" hint="Used for approval limits and reports">
              {(a) => (
                <Select {...a} value={regional.base_currency} onChange={(e) => setRegional({ ...regional, base_currency: e.target.value })}>
                  {CURRENCIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Time zone" hint="Cut-offs and times show in this zone">
              {(a) => (
                <Select {...a} value={regional.time_zone} onChange={(e) => setRegional({ ...regional, time_zone: e.target.value })}>
                  {zones.map((z) => (
                    <option key={z}>{z}</option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
        </div>
        <SaveBar
          dirty={dirty}
          saving={save.isPending}
          onReset={() => {
            setValues(initial);
            setRegional(initialRegional);
            setErrors({});
          }}
        />
      </Card>
    </form>
  );
}
