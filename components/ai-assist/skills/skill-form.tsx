"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { DRAFTING_TOOLS, EVAL_SUITES, EXTERNAL_CONTENT_TOOLS, PURSER_TOOLS, SKILL_NAME, validateVersion, type SkillVersionCreate } from "@/lib/api/ai-admin";
import { Button, Checkbox, Select, Textarea, TextInput } from "@/components/ui";
import { IconPlus, IconTrash } from "@/components/ui/icons";

export interface SkillFormValues {
  name: string;
  description: string;
  version: SkillVersionCreate;
}

/** Client-side checks with the API's field paths (the server checks the same; its 422s land on the same fields). */
export function validateSkill(v: SkillFormValues, withName: boolean, t: ReturnType<typeof useT<"purser">>): Record<string, string> {
  const e: Record<string, string> = {};
  if (withName) {
    if (!SKILL_NAME.test(v.name.trim())) e.name = t("skills.form.nameInvalid");
    if (!v.description.trim()) e.description = t("skills.form.descriptionNeeded");
  }
  const ve = validateVersion(v.version, withName ? "version" : "");
  for (const [k, msg] of Object.entries(ve)) e[k] = msg;
  return e;
}

/**
 * New skill (name + first version) or a new version of a skill: prompt template, the tools it may use (drafting
 * and outside-content tools are tagged), the eval suite that gates it, and examples.
 */
export function SkillForm({ initial, withName, errors, onChange }: { initial: SkillFormValues; withName: boolean; errors: Record<string, string>; onChange: (v: SkillFormValues) => void }) {
  const t = useT("purser");
  const [v, setV] = useState(initial);
  const [other, setOther] = useState("");
  const p = (k: string) => (withName ? `version.${k}` : k);
  const set = (next: SkillFormValues) => {
    setV(next);
    onChange(next);
  };
  const setVersion = (patch: Partial<SkillVersionCreate>) => set({ ...v, version: { ...v.version, ...patch } });
  const tools = v.version.tool_allowlist;
  const toggleTool = (name: string, on: boolean) => setVersion({ tool_allowlist: on ? [...tools, name] : tools.filter((x) => x !== name) });
  const extra = tools.filter((x) => !(PURSER_TOOLS as readonly string[]).includes(x));
  const examples = v.version.examples ?? [];

  return (
    <div className="flex flex-col gap-5">
      {withName && (
        <>
          <TextInput label={t("skills.form.name")} required value={v.name} onChange={(val) => set({ ...v, name: val })} error={errors.name} maxLength={80} />
          <Textarea label={t("skills.form.description")} required value={v.description} onChange={(d) => set({ ...v, description: d })} error={errors.description} rows={2} maxLength={500} />
        </>
      )}
      <Textarea
        label={t("skills.form.prompt")}
        hint={t("skills.form.promptHint")}
        required
        value={v.version.prompt_template}
        onChange={(d) => setVersion({ prompt_template: d })}
        error={errors[p("prompt_template")]}
        rows={6}
        maxRows={16}
        maxLength={8000}
        className="[&_textarea]:font-mono [&_textarea]:text-[12.5px]"
      />
      <fieldset className="m-0 border-0 p-0">
        <legend className="mb-1 text-[12.5px] font-medium text-ink-2">{t("skills.allowlist")}</legend>
        <p className="m-0 mb-2.5 text-[12px] text-ink-4">{t("skills.form.toolsHint")}</p>
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {PURSER_TOOLS.map((name) => (
            <div key={name} className={cn("flex items-center justify-between gap-2 rounded-control border border-line-soft px-3 py-2", tools.includes(name) && "border-action-line bg-action-tint/30")}>
              <Checkbox checked={tools.includes(name)} onChange={(on) => toggleTool(name, on)} label={<span className="mono text-[12px]">{name}</span>} />
              {DRAFTING_TOOLS.includes(name) && <span className="rounded-chip bg-subtle px-1.5 py-px text-[11px] text-ink-3">{t("skills.form.drafts")}</span>}
              {EXTERNAL_CONTENT_TOOLS.includes(name) && <span className="rounded-chip bg-warn-tint px-1.5 py-px text-[11px] text-warn-ink">{t("skills.form.outside")}</span>}
            </div>
          ))}
        </div>
        {extra.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {extra.map((x) => (
              <button key={x} type="button" onClick={() => toggleTool(x, false)} className="mono inline-flex items-center gap-1 rounded-chip bg-subtle px-2 py-1 text-[12px] text-ink-3 hover:text-ink" aria-label={t("skills.form.removeTool", { tool: x })}>
                {x} ×
              </button>
            ))}
          </div>
        )}
        <div className="mt-2 flex items-end gap-2">
          <div className="flex-1 sm:max-w-[260px]">
            <TextInput label={t("skills.form.otherTool")} labelHidden placeholder={t("skills.form.otherTool")} value={other} onChange={(val) => setOther(val.toLowerCase())} className="mono" />
          </div>
          <Button
            variant="secondary"
            size="sm"
            disabled={!other.trim() || tools.includes(other.trim())}
            onClick={() => {
              toggleTool(other.trim(), true);
              setOther("");
            }}
          >
            {t("skills.form.addTool")}
          </Button>
        </div>
        {errors[p("tool_allowlist")] && (
          <p role="alert" className="m-0 mt-1.5 text-[12.5px] text-block-ink">
            {errors[p("tool_allowlist")]}
          </p>
        )}
      </fieldset>
      <Select
        label={t("skills.suite")}
        hint={t("skills.form.suiteHint")}
        required
        value={v.version.eval_suite_id}
        onChange={(s) => setVersion({ eval_suite_id: s })}
        error={errors[p("eval_suite_id")]}
        options={EVAL_SUITES.map((s) => ({ value: s.id, label: `${s.id} · ${t("skills.form.cases", { count: s.cases.length })}` }))}
      />
      <fieldset className="m-0 border-0 p-0">
        <legend className="mb-2 text-[12.5px] font-medium text-ink-2">{t("skills.examples")}</legend>
        <div className="flex flex-col gap-3">
          {examples.map((ex, i) => (
            <div key={i} className="flex flex-col gap-2 rounded-card border border-line-soft p-3">
              <div className="flex items-center justify-between">
                <span className="text-[12px] text-ink-4">{t("skills.form.example", { n: i + 1 })}</span>
                <Button size="sm" variant="ghost" icon={<IconTrash size={13} />} onClick={() => setVersion({ examples: examples.filter((_, j) => j !== i) })}>
                  {t("skills.form.removeExample")}
                </Button>
              </div>
              <TextInput label={t("skills.form.question")} value={ex.question} onChange={(val) => setVersion({ examples: examples.map((x, j) => (j === i ? { ...x, question: val } : x)) })} error={errors[p(`examples.${i}.question`)]} />
              <Textarea label={t("skills.form.answer")} value={ex.answer} onChange={(a) => setVersion({ examples: examples.map((x, j) => (j === i ? { ...x, answer: a } : x)) })} error={errors[p(`examples.${i}.answer`)]} rows={2} />
            </div>
          ))}
          {examples.length < 20 && (
            <Button variant="dashed" icon={<IconPlus size={14} />} onClick={() => setVersion({ examples: [...examples, { question: "", answer: "" }] })}>
              {t("skills.form.addExample")}
            </Button>
          )}
        </div>
      </fieldset>
    </div>
  );
}
