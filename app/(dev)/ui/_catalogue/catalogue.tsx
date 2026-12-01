"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";
import { setMockWorkspaceAi, useAiEnabled } from "@/lib/api/me";
import { useTheme } from "@/lib/theme";
import { Segmented, Select, Switch } from "@/components/ui";
import { IconMoon, IconSun } from "@/components/ui/icons";
import { useUiT } from "@/components/ui/i18n";
import { ActionsSection } from "./actions";
import { AiSection } from "./ai";
import { DisplaySection } from "./display";
import { InputsSection } from "./inputs";
import { OverlaysSection } from "./overlays";
import { PickersSection } from "./pickers";
import { ChartsSection, DocumentsSection, MapSection } from "./visual";

const GROUPS = [
  "actions",
  "inputs",
  "pickers",
  "display",
  "overlays",
  "charts",
  "map",
  "documents",
  "ai",
] as const;

/** The component catalogue: every group and state, with theme, density, direction and AI switches. */
export function Catalogue() {
  const t = useUiT();
  const theme = useTheme();
  const ai = useAiEnabled();
  const client = useQueryClient();
  const [dir, setDir] = useState<"ltr" | "rtl">("ltr");
  const [active, setActive] = useState<string>("actions");
  // Specimens use live clocks and relative times: render them on the client only (no hydration drift).
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  useEffect(() => {
    const prev = document.documentElement.dir || "ltr";
    document.documentElement.dir = dir;
    return () => {
      document.documentElement.dir = prev;
    };
  }, [dir]);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        const top = entries
          .filter((e) => e.isIntersecting)
          .sort(
            (a, b) => a.boundingClientRect.top - b.boundingClientRect.top,
          )[0];
        if (top) setActive(top.target.id);
      },
      { rootMargin: "-80px 0px -60% 0px" },
    );
    GROUPS.forEach((g) => {
      const el = document.getElementById(g);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, []);

  const jump = (g: string) => {
    document
      .getElementById(g)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
    setActive(g);
  };

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="z-40 border-b border-hairline bg-canvas/80 backdrop-blur-md backdrop-saturate-150 md:sticky md:top-0">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 md:px-8">
          <div className="me-auto min-w-0">
            <h1 className="m-0 text-heading text-ink">
              {t("catalogue.title")}
            </h1>
            <p className="m-0 text-[12px] text-ink-4 max-md:hidden">
              {t("catalogue.subtitle")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Segmented
              size="sm"
              label={t("catalogue.theme")}
              value={theme.theme}
              onChange={(v) => theme.setTheme(v)}
              items={[
                {
                  key: "light",
                  label: t("catalogue.light"),
                  icon: <IconSun size={12} />,
                },
                {
                  key: "dark",
                  label: t("catalogue.dark"),
                  icon: <IconMoon size={12} />,
                },
                { key: "system", label: t("catalogue.system") },
              ]}
            />
            <Segmented
              size="sm"
              label={t("catalogue.density")}
              value={theme.density}
              onChange={(v) => theme.setDensity(v)}
              items={[
                { key: "comfortable", label: t("catalogue.comfortable") },
                { key: "compact", label: t("catalogue.compact") },
              ]}
            />
            <Segmented
              size="sm"
              label={t("catalogue.direction")}
              value={dir}
              onChange={setDir}
              items={[
                { key: "ltr", label: "LTR" },
                { key: "rtl", label: "RTL" },
              ]}
            />
            <Switch
              size="sm"
              checked={ai.enabled}
              onChange={(on) => {
                setMockWorkspaceAi(on);
                void client.invalidateQueries({ queryKey: ["ai"] });
              }}
              label={t("catalogue.ai")}
            />
          </div>
        </div>
        <div className="mx-auto max-w-[1440px] px-4 pb-2 lg:hidden md:px-8">
          <Select
            label={t("catalogue.jump")}
            labelHidden
            value={active}
            onChange={jump}
            options={GROUPS.map((g) => ({
              value: g,
              label: t(`catalogue.groups.${g}`),
            }))}
          />
        </div>
      </header>
      <div className="mx-auto flex max-w-[1440px] gap-8 px-4 md:px-8">
        <nav
          aria-label={t("catalogue.groupsNav")}
          className="sticky top-[88px] hidden h-fit w-44 shrink-0 py-8 lg:block"
        >
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
            {GROUPS.map((g) => (
              <li key={g}>
                <a
                  href={`#${g}`}
                  onClick={(e) => {
                    e.preventDefault();
                    jump(g);
                  }}
                  aria-current={active === g ? "true" : undefined}
                  className={cn(
                    "block rounded-md px-2.5 py-1.5 text-[13px] transition-colors",
                    active === g
                      ? "bg-panel font-medium text-ink shadow-raise"
                      : "text-ink-3 hover:bg-subtle hover:text-ink",
                  )}
                >
                  {t(`catalogue.groups.${g}`)}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <main className="min-w-0 flex-1 pb-24">
          {mounted && (
            <>
              <ActionsSection />
              <InputsSection />
              <PickersSection />
              <DisplaySection />
              <OverlaysSection />
              <ChartsSection />
              <MapSection />
              <DocumentsSection />
              <AiSection />
            </>
          )}
        </main>
      </div>
    </div>
  );
}
