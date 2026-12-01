"use client";

import { useId, useState } from "react";
import { LEVEL_LABEL, LEVEL_NOTE, effectiveLevel, useSetPolicy, type Automation, type AutonomyLevel, type PolicyChange } from "@/lib/api/automations/legacy";
import { errorMessage } from "@/lib/api/core/errors";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/combobox";
import { IconChevronDown } from "@/components/ui/icons";
import { AiLabel, AiMark } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { AutomationStatusLabel, IconLock, LevelPicker, pct } from "./parts";

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className="mono m-0 mt-0.5 text-[15px] text-ink">{value}</dd>
    </div>
  );
}

export function AutomationCard({ a, delay }: { a: Automation; delay: number }) {
  const toast = useToast();
  const setPolicy = useSetPolicy();
  const [open, setOpen] = useState(false);
  const rulesId = useId();

  const change = (c: PolicyChange, done: string) =>
    setPolicy.mutate(
      { key: a.key, change: c },
      {
        onSuccess: () => toast(done),
        onError: (e) => toast(errorMessage(e), { tone: "block" }),
      },
    );

  const locked = a.rules.filter((r) => r.never_automatic);
  const today = a.stats.today.unit ? `${a.stats.today.count} ${a.stats.today.unit}` : String(a.stats.today.count);
  const s = a.suggestion;
  const suggestionRule = s && a.rules.find((r) => r.action_type === s.action_type);

  return (
    <article className="lift flex animate-up flex-col gap-3 rounded-card border border-hairline bg-white p-4" style={{ animationDelay: `${delay}s` }} aria-labelledby={`${rulesId}-name`}>
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <AiMark size={30} className="rounded-[9px]" />
          <div className="min-w-0">
            <h2 id={`${rulesId}-name`} className="m-0 text-[14px] font-semibold">{a.name}</h2>
            <div className="text-[12.5px] text-ink-4">{a.job}</div>
          </div>
        </div>
        <AutomationStatusLabel status={a.paused ? "paused" : a.status} />
      </div>

      <dl className="m-0 grid grid-cols-3 gap-2 text-[12px] text-ink-4">
        <Stat label="Today" value={today} />
        <Stat label="Accuracy" value={pct(a.stats.accuracy, 1)} />
        <Stat label="Approved as-is" value={pct(a.stats.approved_as_is)} />
      </dl>

      <div>
        <div className="mb-1.5 text-[12px] text-ink-4" id={`${rulesId}-before`}>Before it acts</div>
        <LevelPicker
          label={`${a.name} approval level`}
          value={a.level}
          onChange={(level) => change({ level }, `${a.name} · ${LEVEL_LABEL[level]}`)}
        />
        <p className="m-0 mt-1.5 text-[12px] text-ink-4">
          {LEVEL_NOTE[a.level]}
          {a.level !== "always_ask" && locked.length > 0 && <> {locked.length === 1 ? "1 action" : `${locked.length} actions`} below still always ask.</>}
        </p>
      </div>

      {s && suggestionRule && (
        <div className="flex flex-col gap-2 rounded-[9px] border border-hairline bg-subtle px-3 py-2.5" role="group" aria-label="Suggested by AI">
          <AiLabel>Suggested by AI</AiLabel>
          <div className="text-[13px] font-medium">{s.text}</div>
          <div className="text-[12px] text-ink-4">{s.evidence}</div>
          <div className="flex flex-wrap gap-1.5">
            <Button
              variant="primary"
              size="sm"
              className="max-md:h-11"
              disabled={setPolicy.isPending}
              onClick={() => change({ action_type: s.action_type, level: s.to_level }, `${suggestionRule.label} · now ${LEVEL_LABEL[s.to_level]}`)}
            >
              Raise to {LEVEL_LABEL[s.to_level]}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              className="max-md:h-11"
              disabled={setPolicy.isPending}
              onClick={() => change({ action_type: s.action_type, dismiss_suggestion: true }, `Kept at ${LEVEL_LABEL[s.from_level]}`)}
            >
              Keep {LEVEL_LABEL[s.from_level]}
            </Button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        {a.skills.map((t) => (
          <span key={t} className="rounded-[10px] bg-canvas px-2 py-0.5 text-[11.5px] text-ink-2">{t}</span>
        ))}
      </div>

      <div className="mt-auto border-t border-line-soft pt-1">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={rulesId}
          onClick={() => setOpen((o) => !o)}
          className="press flex min-h-11 w-full items-center justify-between gap-2 rounded-md text-left text-[12.5px] text-ink-3 hover:text-ink md:min-h-8"
        >
          <span>
            Rules by action <span className="text-ink-5">· {a.rules.length}</span>
            {locked.length > 0 && (
              <span className="ml-2 inline-flex items-center gap-1 text-ink-4">
                <IconLock size={12} />
                {locked.length} never automatic
              </span>
            )}
          </span>
          <IconChevronDown size={14} className={cn("transition-transform", open && "rotate-180")} />
        </button>
        {open && (
          <ul id={rulesId} className="m-0 flex list-none flex-col gap-1 p-0 pb-1">
            {a.rules.map((r) => (
              <RuleRow key={r.action_type} a={a} rule={r} onChange={(level) => change({ action_type: r.action_type, level }, `${r.label} · ${level ? LEVEL_LABEL[level] : `same as ${a.name}`}`)} />
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}

function RuleRow({ a, rule, onChange }: { a: Automation; rule: Automation["rules"][number]; onChange: (l: AutonomyLevel | null) => void }) {
  const id = useId();
  if (rule.never_automatic) {
    return (
      <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-[9px] bg-subtle px-2.5 py-2" data-locked="true">
        <span className="min-w-0 flex-1 basis-[200px]">
          <span className="block text-[13px]">{rule.label}</span>
          <span className="block text-[11.5px] text-ink-4">Never automatic · {rule.never_reason}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-[7px] border border-control bg-white px-2 py-1 text-[12px] font-medium text-ink-2" aria-label={`${rule.label}: Always ask, locked`}>
          <IconLock size={12} />
          Always ask
        </span>
      </li>
    );
  }
  const eff = effectiveLevel(rule, a);
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-2.5 py-2">
      <label htmlFor={id} className="min-w-0 flex-1 basis-[200px] text-[13px]">
        {rule.label}
        {rule.level === null && <span className="block text-[11.5px] text-ink-4">Follows {a.name}: {LEVEL_LABEL[eff]}</span>}
      </label>
      <div className="w-full shrink-0 sm:w-[200px]">
        <Select
          id={id}
          value={rule.level ?? ""}
          onChange={(v) => {
            const next = v ? (v as AutonomyLevel) : null;
            if (next !== rule.level) onChange(next);
          }}
          options={[
            { value: "", label: "Same as automation" },
            { value: "always_ask", label: LEVEL_LABEL.always_ask },
            { value: "ask_if_unsure", label: LEVEL_LABEL.ask_if_unsure },
            { value: "act_then_tell", label: LEVEL_LABEL.act_then_tell },
          ]}
          className="md:h-8"
        />
      </div>
    </li>
  );
}
