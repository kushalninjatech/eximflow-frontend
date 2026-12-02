"use client";

// Tasks panel — tasks on any record: owner, due date, checklist. Open first; done ones fold away.
import { useMemo, useState } from "react";
import { etagFor } from "@/lib/api/core/etag";
import { errorMessage } from "@/lib/api/core/errors";
import type { Subject } from "@/lib/api/core/keys";
import { cn } from "@/lib/cn";
import { IconChevronDown, IconChevronRight, IconPlus } from "@/components/ui/icons";
import { AiMark } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { useMembers, memberName } from "@/lib/api/comments";
import { useAddChecklistItem, useArchiveTask, useCreateTask, useRestoreTask, useTasks, useUpdateChecklistItem, useUpdateTask, type Task } from "@/lib/api/tasks";
import { Avatar, Checkbox } from "../_adapters/display";
import { Menu } from "../_adapters/menu";
import { usePatternsT } from "../i18n";
import { IconMore } from "@/components/ui/icons";
import { ErrorPanel } from "../states/states";
import { DateText } from "../table/cells";

function dueTone(task: Task): string {
  if (!task.due_at || task.status === "done") return "text-ink-4";
  const ms = Date.parse(task.due_at) - Date.now();
  if (ms < 6 * 3_600_000) return "text-block-ink font-medium";
  if (ms < 48 * 3_600_000) return "text-warn-ink";
  return "text-ink-4";
}

function TaskRow({ task, readOnly }: { task: Task; readOnly?: boolean }) {
  const t = usePatternsT();
  const toast = useToast();
  const members = useMembers();
  const update = useUpdateTask();
  const archive = useArchiveTask();
  const restore = useRestoreTask();
  const check = useUpdateChecklistItem();
  const addItem = useAddChecklistItem();
  const [open, setOpen] = useState(false);
  const [newItem, setNewItem] = useState("");
  const done = task.status === "done";
  const owner = memberName(members.data, task.assignee_user_id);
  const fail = (e: unknown) => toast(errorMessage(e), { tone: "block" });

  const setStatus = (status: Task["status"]) => update.mutate({ path: { task_id: task.id }, body: { status }, ifMatch: etagFor(task.version) }, { onError: fail });

  return (
    <li className={cn("group/t flex flex-col rounded-control border border-transparent px-1.5 py-1.5 hover:border-line-soft hover:bg-subtle", task.archived_at && "opacity-60")}>
      <div className="flex items-start gap-2.5">
        <label className="flex size-6 shrink-0 items-center justify-center max-md:size-11 pointer-coarse:size-11">
          <Checkbox checked={done} disabled={readOnly || update.isPending} onChange={() => setStatus(done ? "open" : "done")} aria-label={done ? t("tasks.reopen", { title: task.title }) : t("tasks.complete", { title: task.title })} className="rounded-full" />
        </label>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 pt-0.5">
          <span className={cn("text-[13.5px] leading-5", done ? "text-ink-4 line-through decoration-ink-6" : "text-ink")}>
            {task.source === "ai" && <AiMark size={11} className="mr-1.5 inline-block rounded-[3px] align-[-1px]" />}
            {task.title}
          </span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px]">
            {task.due_at && <DateText value={task.due_at} mode="relative" className={dueTone(task)} />}
            {task.status !== "open" && task.status !== "done" && <span className="text-ink-3">{task.status_label}</span>}
            {task.checklist_total > 0 && (
              <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="inline-flex items-center gap-0.5 text-ink-4 hover:text-ink">
                {open ? <IconChevronDown size={11} /> : <IconChevronRight size={11} />}
                {t("tasks.checklist", { done: task.checklist_done, total: task.checklist_total })}
              </button>
            )}
          </span>
        </div>
        {owner && <Avatar name={owner} size={22} className="mt-0.5" />}
        {!readOnly && (
          <Menu
            label={t("tasks.actions", { title: task.title })}
            items={[
              { id: "progress", label: t("tasks.status.in_progress"), checked: task.status === "in_progress", onSelect: () => setStatus("in_progress") },
              { id: "waiting", label: t("tasks.status.waiting_external"), checked: task.status === "waiting_external", onSelect: () => setStatus("waiting_external") },
              { id: "blocked", label: t("tasks.status.blocked"), checked: task.status === "blocked", onSelect: () => setStatus("blocked") },
              { id: "checklist", label: t("tasks.addChecklist"), separator: true, onSelect: () => setOpen(true) },
              ...(members.data ?? []).map((m, i) => ({
                id: `assign-${m.user_id}`,
                label: m.full_name,
                section: i === 0 ? t("tasks.assign") : undefined,
                separator: i === 0,
                checked: task.assignee_user_id === m.user_id,
                onSelect: () => update.mutate({ path: { task_id: task.id }, body: { assignee_user_id: m.user_id }, ifMatch: etagFor(task.version) }, { onError: fail }),
              })),
              task.archived_at
                ? { id: "restore", label: t("tasks.restore"), separator: true, onSelect: () => restore.mutate({ path: { task_id: task.id } }, { onError: fail }) }
                : { id: "archive", label: t("tasks.archive"), tone: "danger" as const, separator: true, onSelect: () => archive.mutate({ path: { task_id: task.id }, ifMatch: etagFor(task.version) }, { onSuccess: () => toast(t("tasks.archived")), onError: fail }) },
            ]}
            trigger={(p) => (
              <button {...p} type="button" aria-label={t("tasks.actions", { title: task.title })} className="flex size-6 shrink-0 items-center justify-center rounded text-ink-4 opacity-0 hover:bg-hover group-hover/t:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100 max-md:size-11 pointer-coarse:size-11 max-md:opacity-100">
                <IconMore size={14} />
              </button>
            )}
          />
        )}
      </div>
      {open && (
        <ul className="m-0 ml-8 mt-1.5 flex list-none flex-col gap-1 border-l border-line-soft p-0 pl-3">
          {task.checklist.map((i) => (
            <li key={i.id} className="flex items-center gap-2 text-[13px]">
              <Checkbox
                checked={i.done}
                disabled={readOnly}
                onChange={() => check.mutate({ path: { task_id: task.id, checklist_item_id: i.id }, body: { done: !i.done }, ifMatch: etagFor(task.version) }, { onError: fail })}
                aria-label={i.label}
              />
              <span className={i.done ? "text-ink-4 line-through decoration-ink-6" : "text-ink-2"}>{i.label}</span>
            </li>
          ))}
          {!readOnly && (
            <li>
              <form noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newItem.trim()) return;
                  addItem.mutate({ path: { task_id: task.id }, body: { label: newItem.trim() }, ifMatch: etagFor(task.version) }, { onSuccess: () => setNewItem(""), onError: fail });
                }}
              >
                <input value={newItem} onChange={(e) => setNewItem(e.target.value)} placeholder={t("tasks.addItem")} aria-label={t("tasks.addItem")} className="h-8 w-full rounded-control border border-transparent bg-transparent px-1.5 text-[13px] outline-none placeholder:text-ink-4 focus:border-control focus:bg-panel max-md:h-11 pointer-coarse:h-11" />
              </form>
            </li>
          )}
        </ul>
      )}
    </li>
  );
}

export function TasksPanel({ subject, readOnly, className }: { subject: Subject; readOnly?: boolean; className?: string }) {
  const t = usePatternsT();
  const toast = useToast();
  const tasks = useTasks(subject);
  const members = useMembers();
  const create = useCreateTask();
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [assignee, setAssignee] = useState("");
  const [showDone, setShowDone] = useState(false);
  const open = useMemo(() => tasks.items.filter((x) => x.status !== "done" && x.status !== "cancelled").sort((a, b) => (a.due_at ?? "9").localeCompare(b.due_at ?? "9")), [tasks.items]);
  const done = useMemo(() => tasks.items.filter((x) => x.status === "done" || x.status === "cancelled"), [tasks.items]);

  const add = () => {
    if (!title.trim()) return;
    create.mutate(
      { body: { subject_type: subject.type, subject_id: subject.id, title: title.trim(), due_at: due ? new Date(`${due}T17:00:00`).toISOString() : null, assignee_user_id: assignee || null, priority: "normal", checklist: [] } },
      { onSuccess: () => (setTitle(""), setDue("")), onError: (e) => toast(errorMessage(e), { tone: "block" }) },
    );
  };

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {!readOnly && (
        <form noValidate
          className="flex flex-wrap items-center gap-1.5 rounded-control border border-control bg-panel p-1 focus-within:border-action"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <IconPlus size={14} className="ml-1.5 text-ink-4" />
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("tasks.new")} aria-label={t("tasks.new")} className="h-8 min-w-[140px] flex-1 bg-transparent px-1 text-[13.5px] outline-none placeholder:text-ink-4 max-md:h-11 pointer-coarse:h-11" />
          <input type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label={t("tasks.due")} className="h-8 rounded-[6px] border border-line-soft bg-subtle px-1.5 text-[12px] text-ink-3 outline-none max-md:h-11 pointer-coarse:h-11" />
          <select value={assignee} onChange={(e) => setAssignee(e.target.value)} aria-label={t("tasks.owner")} className="h-8 max-w-[140px] rounded-[6px] border border-line-soft bg-subtle px-1.5 text-[12px] text-ink-3 outline-none max-md:h-11 pointer-coarse:h-11">
            <option value="">{t("tasks.me")}</option>
            {members.data?.map((m) => (
              <option key={m.user_id} value={m.user_id}>
                {m.full_name}
              </option>
            ))}
          </select>
          <button type="submit" disabled={!title.trim() || create.isPending} className="h-8 rounded-[6px] bg-ink px-2.5 text-[12.5px] font-medium text-on-ink disabled:opacity-40 max-md:h-11 pointer-coarse:h-11">
            {t("tasks.add")}
          </button>
        </form>
      )}
      {tasks.query.error ? (
        <ErrorPanel error={tasks.query.error} onRetry={() => tasks.query.refetch()} compact />
      ) : tasks.query.isLoading ? (
        <span className="h-16 animate-pulse rounded-control bg-canvas" aria-hidden="true" />
      ) : open.length === 0 && done.length === 0 ? (
        <p className="m-0 py-3 text-center text-[13px] text-ink-4">{t("tasks.empty")}</p>
      ) : (
        <>
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
            {open.map((x) => (
              <TaskRow key={x.id} task={x} readOnly={readOnly} />
            ))}
          </ul>
          {done.length > 0 && (
            <div className="flex flex-col gap-1">
              <button type="button" onClick={() => setShowDone((s) => !s)} aria-expanded={showDone} className="flex h-8 items-center gap-1 self-start rounded-control px-1.5 text-[12.5px] text-ink-4 hover:text-ink max-md:h-11 pointer-coarse:h-11">
                {showDone ? <IconChevronDown size={12} /> : <IconChevronRight size={12} />}
                {t("tasks.doneCount", { count: done.length })}
              </button>
              {showDone && (
                <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
                  {done.map((x) => (
                    <TaskRow key={x.id} task={x} readOnly={readOnly} />
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
