// AIA-05 Skills and evals
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatRelative } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useErrorText } from "@/lib/i18n/errors";
import { isApiError, type ApiError } from "@/lib/api/core/errors";
import { usePermission } from "@/lib/permissions";
import { useAiFeature } from "@/lib/api/me";
import { useCreateSkill, useSkill, useSkills, versionGate, type SkillRead, type VersionGate } from "@/lib/api/ai-admin";
import { Button, Drawer, useToast } from "@/components/ui";
import { IconChevronRight, IconPlus, IconSpark } from "@/components/ui/icons";
import { ErrorPanel, StatusText } from "@/components/patterns";
import { PageBody, PageHeader } from "@/components/shell/panel";
import { usePaletteAction } from "@/components/shell/palette-actions";
import { AiOffPanel, CardsSkeleton } from "../shared";
import { SkillForm, validateSkill, type SkillFormValues } from "./skill-form";

export const GATE_TONE: Record<VersionGate, "ok" | "warn" | "block" | "neutral" | "info"> = {
  active: "ok",
  ready: "info",
  needs_eval: "warn",
  failed: "block",
  stale: "warn",
  retired: "neutral",
};

/** Map a create/add-version refusal onto the form's fields (422 paths, 400/409 codes with `field`). */
export function serverFieldErrors(e: unknown, prefix: string): Record<string, string> | null {
  if (!isApiError(e)) return null;
  const err = e as ApiError;
  if (err.kind === "validation") return err.fieldErrors;
  const field = err.problem.details?.field as string | undefined;
  if (field) return { [field === "name" ? "name" : `${prefix}${field}`]: err.message };
  return null;
}

function SkillRow({ s }: { s: SkillRead }) {
  const t = useT("purser");
  const detail = useSkill(s.id);
  const versions = detail.data?.versions ?? [];
  const newest = [...versions].sort((a, b) => b.version_no - a.version_no)[0];
  const active = versions.find((v) => v.id === s.active_version_id);
  const gate = newest ? versionGate(newest) : null;
  return (
    <li>
      <Link href={`/settings/ai/skills/${s.id}`} className="group/row flex items-center gap-4 px-5 py-4 text-ink transition-colors hover:bg-hover/50 hover:text-ink">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-subtle text-ink-3">
          <IconSpark size={15} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-medium">{s.name}</span>
          <span className="mt-0.5 line-clamp-1 block text-[12.5px] text-ink-4">{s.description}</span>
        </span>
        <span className="hidden w-28 shrink-0 text-[12.5px] text-ink-3 md:block">{active ? t("skills.activeVersion", { version: active.version_no }) : t("skills.noActive")}</span>
        <span className="w-36 shrink-0 max-md:hidden">
          {gate && newest && (
            <StatusText tone={GATE_TONE[gate]}>
              {t(`skills.gate.${gate}`)} · v{newest.version_no}
            </StatusText>
          )}
        </span>
        <span className="hidden w-24 shrink-0 text-end text-[12px] text-ink-4 wide:block">{formatRelative(s.updated_at)}</span>
        <IconChevronRight size={14} className="shrink-0 text-ink-5 transition-transform group-hover/row:translate-x-0.5 rtl:-scale-x-100" />
      </Link>
      {gate && newest && (
        <div className="-mt-2 px-5 pb-3 ps-[76px] md:hidden">
          <StatusText tone={GATE_TONE[gate]}>
            {t(`skills.gate.${gate}`)} · v{newest.version_no}
          </StatusText>
        </div>
      )}
    </li>
  );
}

const EMPTY: SkillFormValues = { name: "", description: "", version: { prompt_template: "", tool_allowlist: [], eval_suite_id: "purser.core.v1", examples: [] } };

export function SkillsScreen() {
  const t = useT("purser");
  const router = useRouter();
  const toast = useToast();
  const errorText = useErrorText();
  const canManage = usePermission("automations:manage");
  const ai = useAiFeature("skills");
  const q = useSkills();
  const create = useCreateSkill();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<SkillFormValues>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formKey, setFormKey] = useState(0);

  const start = () => {
    setValues(EMPTY);
    setErrors({});
    setFormKey((k) => k + 1);
    setOpen(true);
  };
  usePaletteAction(canManage ? { id: "skills-new", label: t("skills.new"), icon: "plus", ai: true, run: start } : null);

  const submit = () => {
    const e = validateSkill(values, true, t);
    setErrors(e);
    if (Object.keys(e).length) return;
    create.mutate(
      { name: values.name.trim(), description: values.description.trim(), version: values.version },
      {
        onSuccess: (s) => {
          setOpen(false);
          toast(t("skills.created", { name: s.name }), { tone: "ok" });
          router.push(`/settings/ai/skills/${s.id}`);
        },
        onError: (err) => {
          const fe = serverFieldErrors(err, "version.");
          if (fe) setErrors(fe);
          else toast(errorText(err), { tone: "block" });
        },
      },
    );
  };

  return (
    <div data-screen="AIA-05" className="flex flex-1 flex-col">
      <PageHeader
        title={t("skills.title")}
        meta={t("skills.subtitle")}
        crumbs={[{ label: t("switches.title"), href: "/settings/ai" }, { label: t("skills.title") }]}
        actions={
          canManage ? (
            <Button variant="primary" icon={<IconPlus size={14} />} onClick={start}>
              {t("skills.new")}
            </Button>
          ) : undefined
        }
      />
      <PageBody width="narrow" className="max-w-[1080px]">
        {!ai.loading && !ai.enabled && <AiOffPanel title={t("skills.aiOffTitle")} body={t("skills.aiOff")} className="py-8" />}
        {q.isLoading ? (
          <CardsSkeleton rows={4} />
        ) : q.error ? (
          <ErrorPanel error={q.error} onRetry={() => void q.refetch()} />
        ) : !q.data?.length ? (
          <div className="flex flex-col items-center gap-3 rounded-panel border border-dashed border-line px-6 py-14 text-center">
            <p className="m-0 text-[14px] font-medium">{t("skills.emptyTitle")}</p>
            <p className="m-0 max-w-[440px] text-[13px] text-ink-4">{t("skills.empty")}</p>
            {canManage && (
              <Button variant="secondary" icon={<IconPlus size={14} />} onClick={start}>
                {t("skills.new")}
              </Button>
            )}
          </div>
        ) : (
          <ul className="m-0 flex list-none flex-col divide-y divide-line-soft overflow-hidden rounded-panel border border-hairline bg-panel p-0 shadow-raise">
            {q.data.map((s) => (
              <SkillRow key={s.id} s={s} />
            ))}
          </ul>
        )}
        <p className="m-0 text-[12px] leading-[18px] text-ink-4">{t("skills.gateExplainer")}</p>
      </PageBody>
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        size="md"
        title={t("skills.new")}
        description={t("skills.newHint")}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button variant="primary" onClick={submit} loading={create.isPending}>
              {t("skills.createSkill")}
            </Button>
          </div>
        }
      >
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="p-5"
        >
          <SkillForm key={formKey} initial={values} withName errors={errors} onChange={setValues} />
        </form>
      </Drawer>
    </div>
  );
}
