"use client";

// PRN gallery: every print layout (PRN-01…PRN-20) with live first-page thumbnails and samples from many countries.
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Select } from "@/components/ui/combobox";
import { IconArrowLeft, IconClose, IconSearch } from "@/components/ui/icons";
import { EmptyState, Kbd, Segmented, Skeleton } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { DOC_LANGS, LANG_NATIVE, type DocLang } from "@/lib/print/i18n";
import { KIND_META, PAPER_MM, PRINT_GROUPS, type PrintGroup } from "@/lib/print/kinds";
import { samplesOf } from "@/lib/print/samples";
import { PRINT_KINDS, type PrintKind, type PrintSample } from "@/lib/print/types";
import { PrintDocument } from "./print-document";

const MM_PX = 96 / 25.4;
type GroupFilter = "all" | PrintGroup;
type LangChoice = "buyer" | DocLang;

function href(kind: PrintKind, id: string, lang: LangChoice): string {
  return `/print/${kind}/${id}${lang === "buyer" ? "" : `?lang=${lang}`}`;
}

/** First page of a sample, scaled to the card; rendered only once the card scrolls near the viewport. */
function Thumb({ sample, lang }: { sample: PrintSample; lang: LangChoice }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [width, setWidth] = useState(0);
  const paper = sample.data.paper;
  const docLang = lang === "buyer" ? sample.data.lang : lang;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => setWidth(el.clientWidth));
    ro?.observe(el);
    setWidth(el.clientWidth);
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return () => ro?.disconnect();
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "300px" },
    );
    io.observe(el);
    return () => {
      ro?.disconnect();
      io.disconnect();
    };
  }, []);

  const zoom = width ? width / (PAPER_MM[paper].w * MM_PX) : 0;
  return (
    <div
      ref={ref}
      className="pr-thumb relative w-full overflow-hidden rounded-[10px] bg-white ring-1 ring-line transition-shadow duration-200 group-hover:shadow-lift"
      style={{ aspectRatio: `${PAPER_MM[paper].w} / ${PAPER_MM[paper].h}` }}
    >
      {visible && zoom > 0 ? (
        <div className="pointer-events-none absolute start-0 top-0 origin-top-left select-none rtl:origin-top-right" style={{ width: `${PAPER_MM[paper].w}mm`, transform: `scale(${zoom})` }} aria-hidden="true" inert>
          <PrintDocument data={sample.data} lang={docLang} paper={paper} id={sample.id} firstPageOnly />
        </div>
      ) : (
        <div className="flex h-full flex-col gap-2 p-4" aria-hidden="true">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-3 w-1/2" />
          <Skeleton className="mt-3 h-12" rounded="card" />
          <Skeleton className="h-20" rounded="card" />
        </div>
      )}
    </div>
  );
}

function KindCard({ kind, samples, lang }: { kind: PrintKind; samples: PrintSample[]; lang: LangChoice }) {
  const t = useT("print");
  const meta = KIND_META[kind];
  const title = t(`kinds.${kind}`);
  const first = samples[0];
  return (
    <li className="list-none">
      <article className="group flex h-full flex-col rounded-panel border border-line bg-panel p-3 shadow-raise transition-[box-shadow,transform] duration-200 ease-out-expo hover:-translate-y-0.5 hover:shadow-lift" data-testid="kind-card" data-kind={kind}>
        {first && (
          <Link href={href(kind, first.id, lang)} aria-label={t("ui.gallery.open", { title })} className="block rounded-[10px] focus-visible:outline-2 focus-visible:outline-offset-2">
            <Thumb sample={first} lang={lang} />
          </Link>
        )}
        <div className="mt-3 flex items-center gap-2 px-1">
          <span className="mono rounded-md border border-line bg-subtle px-1.5 py-px text-[11px] text-ink-3">{meta.screen}</span>
          <span className="text-[11.5px] font-medium uppercase tracking-[0.06em] text-ink-3">{t(`ui.group.${meta.group}`)}</span>
          <span className="ms-auto text-[12px] tabular-nums text-ink-3">{t("ui.gallery.samples", { count: samples.length })}</span>
        </div>
        <h2 className="m-0 mt-1.5 px-1 text-[15px] font-semibold leading-5 tracking-[-0.01em] text-ink">{title}</h2>
        <ul className="m-0 mt-2 flex list-none flex-col gap-0.5 p-0">
          {samples.map((s) => (
            <li key={s.id}>
              <Link
                href={href(kind, s.id, lang)}
                className="flex min-h-9 items-center gap-2 rounded-md px-1.5 text-[12.5px] text-ink-3 transition-colors hover:bg-subtle hover:text-ink max-md:min-h-11"
              >
                <span className="min-w-0 flex-1 truncate">{s.summary}</span>
                {s.data.paper === "Letter" && <span className="shrink-0 rounded border border-line px-1 text-[10.5px] text-ink-3">{t("ui.paperSize.Letter")}</span>}
                <span className="mono shrink-0 rounded bg-subtle px-1 text-[10.5px] uppercase text-ink-3" title={LANG_NATIVE[s.data.lang]}>
                  {s.data.lang}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </article>
    </li>
  );
}

export function PrintGalleryScreen() {
  const t = useT("print");
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<GroupFilter>("all");
  const [lang, setLang] = useState<LangChoice>("buyer");
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target;
      const typing = el instanceof HTMLElement && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
      if (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const all = useMemo(() => PRINT_KINDS.map((k) => ({ kind: k, samples: samplesOf(k) })), []);
  const needle = q.trim().toLowerCase();
  const matches = useMemo(
    () =>
      all.filter(({ kind, samples }) => {
        if (!needle) return true;
        const hay = [t(`kinds.${kind}`), kind.replace(/-/g, " "), KIND_META[kind].screen, ...samples.flatMap((s) => [s.summary, s.data.number])].join(" ").toLowerCase();
        return hay.includes(needle);
      }),
    [all, needle, t],
  );
  const shown = group === "all" ? matches : matches.filter((m) => KIND_META[m.kind].group === group);
  const counts = (g: GroupFilter) => (g === "all" ? matches.length : matches.filter((m) => KIND_META[m.kind].group === g).length);

  const langOptions = [
    { value: "buyer", label: t("ui.preview.buyerLanguage") },
    ...DOC_LANGS.map((l) => ({ value: l, label: LANG_NATIVE[l] })),
  ];

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-line/80 bg-canvas/80 backdrop-blur-xl backdrop-saturate-150">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 py-4 md:px-8 md:py-5">
          <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
            <div className="min-w-0 flex-1">
              <Link href="/documents" className="mb-1 inline-flex min-h-8 items-center gap-1 text-[12.5px] font-medium text-ink-3 hover:text-ink max-md:min-h-11">
                <IconArrowLeft size={13} className="rtl:-scale-x-100" />
                {t("ui.gallery.back")}
              </Link>
              <h1 className="m-0 text-[22px] font-semibold leading-7 tracking-[-0.02em] text-ink md:text-[26px] md:leading-8">{t("ui.gallery.title")}</h1>
              <p className="m-0 mt-1 text-[13.5px] text-ink-3">{t("ui.gallery.subtitle")}</p>
            </div>
            <span className="text-[12.5px] tabular-nums text-ink-3" aria-live="polite" data-testid="layout-count">
              {t("ui.gallery.count", { count: shown.length })}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative flex h-9 min-w-[240px] flex-1 items-center md:max-w-[380px] max-md:h-11 max-md:w-full max-md:min-w-0 max-md:basis-full">
              <span className="sr-only">{t("ui.gallery.searchLabel")}</span>
              <IconSearch size={15} className="pointer-events-none absolute start-3 text-ink-4" />
              <input
                ref={searchRef}
                type="search"
                aria-keyshortcuts="/"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape" && q) {
                    e.preventDefault();
                    setQ("");
                  }
                }}
                placeholder={t("ui.gallery.search")}
                className="h-full w-full rounded-control border border-control bg-panel ps-9 pe-14 text-[13.5px] text-ink outline-none placeholder:text-ink-5 focus:border-action focus:ring-2 focus:ring-action/20 [&::-webkit-search-cancel-button]:hidden"
              />
              {q ? (
                <button type="button" onClick={() => setQ("")} aria-label={t("ui.gallery.clear")} className="absolute end-2 flex size-7 items-center justify-center rounded-md text-ink-3 hover:bg-hover hover:text-ink">
                  <IconClose size={13} />
                </button>
              ) : (
                <span className="pointer-events-none absolute end-2.5 max-md:hidden" aria-hidden="true">
                  <Kbd>/</Kbd>
                </span>
              )}
            </label>
            <div className="max-w-full overflow-x-auto [scrollbar-width:none] max-md:-mx-4 max-md:max-w-[calc(100%+2rem)] max-md:px-4">
              <Segmented
                label={t("ui.gallery.groupLabel")}
                value={group}
                onChange={setGroup}
                className="flex-nowrap!"
                items={(["all", ...PRINT_GROUPS] as GroupFilter[]).map((g) => ({ key: g, label: g === "all" ? t("ui.gallery.all") : t(`ui.group.${g}`), count: counts(g) }))}
              />
            </div>
            <div className="flex items-center gap-2 md:ms-auto max-md:flex-1">
              <span className="shrink-0 text-[12.5px] text-ink-3" aria-hidden="true">
                {t("ui.gallery.previewIn")}
              </span>
              <Select label={t("ui.gallery.previewIn")} labelHidden size="sm" value={lang} options={langOptions} onChange={(v) => setLang(v as LangChoice)} className="w-[170px] max-md:min-w-0 max-md:flex-1" />
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-4 pt-6 pb-16 md:px-8">
        {shown.length === 0 ? (
          <EmptyState
            title={t("ui.gallery.emptyTitle", { query: q })}
            drawing="search"
            action={
              <button type="button" onClick={() => setQ("")} className={cn("press inline-flex h-9 items-center rounded-control border border-control bg-panel px-3 text-[13px] font-medium text-ink-2 hover:bg-subtle max-md:h-11")}>
                {t("ui.gallery.clear")}
              </button>
            }
          >
            {t("ui.gallery.emptyBody")}
          </EmptyState>
        ) : (
          <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 min-[1800px]:grid-cols-5" data-testid="gallery-grid">
            {shown.map(({ kind, samples }) => (
              <KindCard key={kind} kind={kind} samples={samples} lang={lang} />
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
