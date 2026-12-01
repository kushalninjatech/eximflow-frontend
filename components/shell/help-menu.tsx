"use client";

// Top bar help: shortcuts, ask Purser how to, contact support.
import { useRef, useState } from "react";
import { useToast } from "@/components/ui/toast";
import { useAiEnabled } from "./ai-state";
import { Drawer } from "./drawer";
import { ShellIcon } from "./nav-icons";
import { Popover, menuKeyDown } from "./popover";
import { useShell } from "./shell-context";
import { Keys } from "./shortcuts";
import { useShellSession as useSession } from "./session";
import { useT } from "./i18n";

export function HelpMenu() {
  const t = useT("shell");
  const shell = useShell();
  const ai = useAiEnabled();
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const item = "flex min-h-9 w-full items-center gap-2.5 rounded-control px-2.5 text-start text-[13px] text-ink-2 hover:bg-hover hover:text-ink focus-visible:bg-hover";
  return (
    <>
      <button
        ref={btn}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t("help.label")}
        className="flex size-8 items-center justify-center rounded-control text-ink-3 transition-colors hover:bg-hover hover:text-ink max-shell:hidden"
      >
        <ShellIcon name="help" size={17} />
      </button>
      <Popover open={open} onClose={() => setOpen(false)} anchor={btn} label={t("help.label")} role="menu" className="w-[260px] p-1.5">
        <div onKeyDown={menuKeyDown}>
          <button type="button" role="menuitem" className={item} onClick={() => (setOpen(false), shell.openShortcuts())}>
            <ShellIcon name="keyboard" size={15} className="text-ink-4" />
            <span className="flex-1">{t("help.shortcuts")}</span>
            <Keys keys="?" />
          </button>
          {ai && (
            <button type="button" role="menuitem" className={item} onClick={() => (setOpen(false), shell.openAssist("purser"))}>
              <span aria-hidden="true" className="ms-0.5 size-3.5 rounded-[4px] bg-gradient-to-br from-ai-cyan via-ai-blue to-ai-coral" />
              <span className="flex-1">{t("help.askPurser")}</span>
            </button>
          )}
          <button type="button" role="menuitem" className={item} onClick={() => (setOpen(false), shell.open("support"))}>
            <ShellIcon name="mail" size={15} className="text-ink-4" />
            <span className="flex-1">{t("help.contact")}</span>
          </button>
        </div>
      </Popover>
    </>
  );
}

/** "Contact support": a short message to the EximFlow team. MOCK: POST /support/requests not in openapi.json. */
export function SupportDrawer() {
  const t = useT("shell");
  const shell = useShell();
  const session = useSession();
  const toast = useToast();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const open = shell.surface === "support";
  const send = async () => {
    if (!text.trim()) return;
    setSending(true);
    // MOCK: POST /support/requests not in openapi.json — delivered by the backend's support inbox when it exists.
    await new Promise((r) => setTimeout(r, 400));
    setSending(false);
    setText("");
    shell.close();
    toast(t("support.sent"));
  };
  return (
    <Drawer
      open={open}
      onClose={shell.close}
      title={t("support.title")}
      footer={
        <div className="flex items-center justify-end gap-2">
          <button type="button" onClick={shell.close} className="press h-9 rounded-control px-3 text-[13px] font-medium text-ink-3 hover:bg-hover max-md:h-11">
            {t("common.cancel")}
          </button>
          <button type="button" onClick={send} disabled={!text.trim() || sending} className="press h-9 rounded-control bg-ink px-3.5 text-[13px] font-medium text-on-ink hover:bg-navy disabled:opacity-40 max-md:h-11">
            {sending ? t("support.sending") : t("support.send")}
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-3 px-4 py-4 md:px-5">
        <p className="m-0 text-[13px] leading-[19px] text-ink-3">{t("support.intro", { email: session.user.email })}</p>
        <label className="flex flex-col gap-1.5">
          <span className="text-[12.5px] font-medium text-ink-2">{t("support.what")}</span>
          <textarea
            data-autofocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={7}
            placeholder={t("support.placeholder")}
            className="resize-y rounded-control border border-control bg-panel px-3 py-2 text-[13.5px] text-ink outline-none placeholder:text-ink-5 focus:border-action"
          />
        </label>
        <p className="m-0 text-[12px] text-ink-4">{t("support.privacy")}</p>
      </div>
    </Drawer>
  );
}
