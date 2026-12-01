"use client";

import { useImperativeHandle, useState, type Ref } from "react";
import { errorMessage } from "@/lib/api/core";
import { useCountryPacks, useTenant, useUpdateTenant, type CountryPack, type Tenant } from "@/lib/api/settings";
import { ErrorState, Skeleton } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { CompanyFields, companyValuesFrom, validateCompany, type CompanyValues } from "@/components/settings/company-fields";
import { StepHeading } from "./step-heading";
import type { StepHandle } from "./steps";

export function CompanyStep({ ref }: { ref?: Ref<StepHandle> }) {
  const tenant = useTenant();
  const packs = useCountryPacks();
  const err = tenant.error ?? packs.error;

  return (
    <section className="flex animate-up flex-col gap-5">
      <StepHeading title="Tell us about your company">These appear on every document you generate.</StepHeading>
      {err ? (
        <ErrorState error={err} onRetry={() => { tenant.refetch(); packs.refetch(); }} />
      ) : !tenant.data || !packs.data ? (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-[66px]" />
          ))}
        </div>
      ) : (
        <CompanyStepForm ref={ref} tenant={tenant.data} packs={packs.data} />
      )}
    </section>
  );
}

function CompanyStepForm({ ref, tenant, packs }: { ref?: Ref<StepHandle>; tenant: Tenant; packs: CountryPack[] }) {
  const save = useUpdateTenant();
  const toast = useToast();
  const [values, setValues] = useState<CompanyValues>(() => companyValuesFrom(tenant));
  const [errors, setErrors] = useState<Record<string, string>>({});

  useImperativeHandle(ref, () => ({
    submit: async () => {
      const pack = packs.find((p) => p.code === values.country);
      const res = validateCompany(values, pack);
      if (!res.ok) {
        setErrors(res.errors);
        return false;
      }
      setErrors({});
      try {
        await save.mutateAsync({ ...res.patch, ...(pack && values.country !== tenant.country ? { time_zone: pack.time_zone } : {}) });
        return true;
      } catch (e) {
        toast(errorMessage(e), { tone: "block" });
        return false;
      }
    },
  }));

  return (
    <form
      noValidate
      onSubmit={(e) => e.preventDefault()}
      aria-label="Company details"
    >
      <CompanyFields values={values} onChange={setValues} errors={errors} packs={packs} showTradingName={false} />
      {Object.keys(errors).length > 0 && (
        <p role="alert" className="m-0 mt-4 text-[13px] text-block-ink">
          Fix the highlighted fields to continue, or skip this step for now.
        </p>
      )}
    </form>
  );
}
