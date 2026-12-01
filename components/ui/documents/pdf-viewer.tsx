"use client";

/**
 * PDF viewer on pdf.js (pdfjs-dist, Apache-2.0), loaded lazily: pages render as they scroll into view, zoom
 * (fit width, ±, keyboard), page navigation, and evidence boxes over the page (normalised [x0, y0, x1, y1]).
 * The worker is served from /pdfjs/pdf.worker.min.mjs (copied from pdfjs-dist, same version).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { cn } from "@/lib/cn";
import { useUiT } from "../i18n";
import { IconChevronDown, IconChevronUp, IconDownload, IconZoomIn, IconZoomOut } from "../icons";
import { ErrorState, Skeleton } from "../primitives";
import { IconButton } from "../button";

export interface EvidenceBox {
  id: string;
  page: number;
  /** Normalised to the page: x0, y0 (top-left) → x1, y1 (bottom-right), 0–1. */
  bbox: [number, number, number, number];
  label?: string;
  tone?: "info" | "warn" | "block" | "ok" | "ai";
}

export interface PdfViewerProps {
  /** URL of the PDF (same origin or CORS-enabled). */
  src: string;
  title: string;
  boxes?: EvidenceBox[];
  /** The box to scroll to and highlight. */
  activeBox?: string | null;
  onBoxClick?: (id: string) => void;
  /** Initial or controlled page (1-based). */
  page?: number;
  onPageChange?: (page: number) => void;
  className?: string;
  /** Height of the scroll area (default fills the parent). */
  height?: number | string;
  downloadName?: string;
}

const BOX_TONE: Record<NonNullable<EvidenceBox["tone"]>, string> = {
  info: "border-action bg-action/10",
  warn: "border-warn bg-warn/12",
  block: "border-block bg-block/10",
  ok: "border-ok bg-ok/10",
  ai: "border-ai-blue bg-ai-cyan/12",
};

/** Scroll only the viewer (never the page around it) so `el` is at the top or centre. */
function scrollWithin(scroller: HTMLElement, el: HTMLElement, at: "start" | "center") {
  const s = scroller.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  const delta = at === "start" ? r.top - s.top - 16 : r.top - s.top - (s.height - r.height) / 2;
  scroller.scrollTo({ top: scroller.scrollTop + delta, behavior: "smooth" });
}

let pdfjsPromise: Promise<typeof import("pdfjs-dist")> | null = null;
function loadPdfjs() {
  pdfjsPromise ??= import("pdfjs-dist").then((m) => {
    m.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
    return m;
  });
  return pdfjsPromise;
}

function Page({ doc, n, scale, boxes, activeBox, onBoxClick, label }: { doc: PDFDocumentProxy; n: number; scale: number; boxes: EvidenceBox[]; activeBox?: string | null; onBoxClick?: (id: string) => void; label: string }) {
  const holder = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [visible, setVisible] = useState(n <= 2);
  useEffect(() => {
    let cancel = false;
    void doc.getPage(n).then((p) => {
      if (cancel) return;
      const vp = p.getViewport({ scale });
      setSize({ w: vp.width, h: vp.height });
    });
    return () => {
      cancel = true;
    };
  }, [doc, n, scale]);
  useEffect(() => {
    const el = holder.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setVisible(true), { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!visible || !size || !canvas.current) return;
    let task: { cancel: () => void; promise: Promise<unknown> } | null = null;
    let cancelled = false;
    void doc.getPage(n).then((p) => {
      if (cancelled || !canvas.current) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const vp = p.getViewport({ scale: scale * dpr });
      const c = canvas.current;
      c.width = vp.width;
      c.height = vp.height;
      task = p.render({ canvas: c, viewport: vp });
      task.promise.catch(() => {});
    });
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [visible, size, doc, n, scale]);
  useEffect(() => {
    if (!activeBox || !boxes.some((b) => b.id === activeBox)) return;
    const box = holder.current?.querySelector<HTMLElement>(`[data-box="${activeBox}"]`);
    const scroller = holder.current?.closest<HTMLElement>("[data-pdf-scroller]");
    if (box && scroller) scrollWithin(scroller, box, "center");
  }, [activeBox, boxes, size]);
  return (
    <div ref={holder} data-page={n} className="relative mx-auto bg-paper shadow-lift ring-1 ring-line" style={{ width: size?.w ?? 612 * scale, height: size?.h ?? 792 * scale }}>
      {!size && <Skeleton className="absolute inset-0" rounded="md" />}
      <canvas ref={canvas} role="img" aria-label={label} className="block size-full" />
      {size &&
        boxes.map((b) => {
          const [x0, y0, x1, y1] = b.bbox;
          const active = b.id === activeBox;
          return (
            <button
              key={b.id}
              type="button"
              data-box={b.id}
              aria-label={b.label}
              aria-pressed={active}
              onClick={() => onBoxClick?.(b.id)}
              className={cn("absolute rounded-[3px] border-2 outline-none transition-[box-shadow,opacity] focus-visible:ring-2 focus-visible:ring-action", BOX_TONE[b.tone ?? "ai"], active ? "opacity-100 shadow-[0_0_0_4px_rgb(21_134_210/0.18)]" : "opacity-70 hover:opacity-100")}
              style={{ left: `${x0 * 100}%`, top: `${y0 * 100}%`, width: `${(x1 - x0) * 100}%`, height: `${(y1 - y0) * 100}%` }}
            >
              {active && b.label && <span className="absolute -top-6 start-0 whitespace-nowrap rounded bg-ink px-1.5 py-0.5 text-[11px] font-medium text-on-ink">{b.label}</span>}
            </button>
          );
        })}
    </div>
  );
}

export function PdfViewer({ src, title, boxes = [], activeBox, onBoxClick, page, onPageChange, className, height = "100%", downloadName }: PdfViewerProps) {
  const t = useUiT();
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [zoom, setZoom] = useState<number | "fit">("fit");
  const [width, setWidth] = useState(0);
  const [pageW, setPageW] = useState(612);
  const [current, setCurrent] = useState(page ?? 1);
  const scroller = useRef<HTMLDivElement>(null);

  const [loadedSrc, setLoadedSrc] = useState(`${src}#${attempt}`);
  if (loadedSrc !== `${src}#${attempt}`) {
    setLoadedSrc(`${src}#${attempt}`);
    setDoc(null);
    setError(null);
  }
  useEffect(() => {
    let cancelled = false;
    let task: { destroy: () => Promise<void> } | null = null;
    void loadPdfjs()
      .then((pdfjs) => {
        const t = pdfjs.getDocument({ url: src });
        task = t;
        return t.promise;
      })
      .then(async (d) => {
        if (cancelled) return;
        const p1 = await d.getPage(1);
        setPageW(p1.getViewport({ scale: 1 }).width);
        setDoc(d);
      })
      .catch((e: Error) => !cancelled && setError(e));
    return () => {
      cancelled = true;
      void task?.destroy();
    };
  }, [src, attempt]);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    setWidth(el.clientWidth);
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [doc]);

  const scale = zoom === "fit" ? Math.max(0.3, (width - 32) / pageW) : zoom;
  const pct = Math.round(scale * 100);
  const total = doc?.numPages ?? 0;
  const goTo = useCallback((n: number) => {
    const target = scroller.current?.querySelector(`[data-page="${n}"]`);
    if (target instanceof HTMLElement && scroller.current) scrollWithin(scroller.current, target, "start");
  }, []);
  useEffect(() => {
    if (page && doc) goTo(page);
  }, [page, doc, goTo]);
  const [prevActive, setPrevActive] = useState(activeBox);
  if (activeBox !== prevActive) {
    setPrevActive(activeBox);
    const b = boxes.find((x) => x.id === activeBox);
    if (b) setCurrent(b.page);
  }

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const pages = Array.from(el.querySelectorAll<HTMLElement>("[data-page]"));
    const mid = el.scrollTop + el.clientHeight / 3;
    const n = pages.findIndex((p) => p.offsetTop + p.offsetHeight > mid) + 1;
    if (n > 0 && n !== current) {
      setCurrent(n);
      onPageChange?.(n);
    }
  };
  const onKey = (e: KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && (e.key === "=" || e.key === "+")) {
      e.preventDefault();
      setZoom(Math.min(4, scale * 1.2));
    } else if ((e.metaKey || e.ctrlKey) && e.key === "-") {
      e.preventDefault();
      setZoom(Math.max(0.3, scale / 1.2));
    } else if ((e.metaKey || e.ctrlKey) && e.key === "0") {
      e.preventDefault();
      setZoom("fit");
    } else if (e.key === "PageDown" && e.altKey) goTo(Math.min(total, current + 1));
    else if (e.key === "PageUp" && e.altKey) goTo(Math.max(1, current - 1));
  };
  const byPage = useMemo(() => {
    const m = new Map<number, EvidenceBox[]>();
    for (const b of boxes) m.set(b.page, [...(m.get(b.page) ?? []), b]);
    return m;
  }, [boxes]);

  return (
    <div className={cn("flex min-h-0 flex-col overflow-hidden rounded-card border border-hairline bg-sunken", className)} style={{ height }} onKeyDown={onKey}>
      <div className="flex items-center gap-1 overflow-x-auto whitespace-nowrap border-b border-hairline bg-panel px-2 py-1.5">
        <IconButton size="sm" label={t("pdf.prevPage")} icon={<IconChevronUp size={14} />} disabled={current <= 1} onClick={() => goTo(current - 1)} />
        <IconButton size="sm" label={t("pdf.nextPage")} icon={<IconChevronDown size={14} />} disabled={!total || current >= total} onClick={() => goTo(current + 1)} />
        <span className="shrink-0 px-1.5 text-[12.5px] tabular-nums text-ink-3" aria-live="polite">
          {total ? t("pdf.pageOf", { page: current, total }) : "—"}
        </span>
        <span className="mx-1 h-4 w-px bg-line" />
        <IconButton size="sm" label={t("pdf.zoomOut")} shortcut="mod+-" icon={<IconZoomOut size={14} />} onClick={() => setZoom(Math.max(0.3, scale / 1.2))} />
        <button type="button" onClick={() => setZoom("fit")} className={cn("h-7 min-w-12 rounded-md px-1.5 text-[12px] tabular-nums hover:bg-subtle max-md:h-10", zoom === "fit" ? "text-action" : "text-ink-3")} aria-label={t("pdf.fitWidth")}>
          {zoom === "fit" ? t("pdf.fit") : `${pct}%`}
        </button>
        <IconButton size="sm" label={t("pdf.zoomIn")} shortcut="mod+=" icon={<IconZoomIn size={14} />} onClick={() => setZoom(Math.min(4, scale * 1.2))} />
        <span className="flex-1" />
        <a href={src} download={downloadName ?? true} className="inline-flex size-7 items-center justify-center rounded-[7px] text-ink-3 hover:bg-subtle hover:text-ink max-md:size-10" aria-label={t("pdf.download")}>
          <IconDownload size={14} />
        </a>
      </div>
      <div ref={scroller} data-pdf-scroller onScroll={onScroll} tabIndex={0} aria-label={title} role="document" className="min-h-0 flex-1 overflow-auto p-4 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-action/30">
        {error ? (
          <ErrorState error={new Error(t("pdf.failed"))} onRetry={() => setAttempt((a) => a + 1)} />
        ) : !doc ? (
          <Skeleton className="mx-auto aspect-[1/1.294] w-full max-w-[640px]" rounded="md" />
        ) : (
          <div className="flex flex-col gap-4">
            {Array.from({ length: total }, (_, i) => (
              <Page key={i} doc={doc} n={i + 1} scale={scale} boxes={byPage.get(i + 1) ?? []} activeBox={activeBox} onBoxClick={onBoxClick} label={t("pdf.pageLabel", { page: i + 1, total, title })} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
