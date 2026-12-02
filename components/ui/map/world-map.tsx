"use client";

/**
 * Ports and vessels on a calm dotted world (equirectangular). Lanes curve between ports; vessels sit on their
 * lane at voyage progress with a heading. Zoom with the buttons, +/- or the wheel (with ⌘/Ctrl); pan by dragging
 * or with the arrow keys. Every marker is a focusable button with a tooltip. Loaded lazily through ./index.
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { cn } from "@/lib/cn";
import { useUiT } from "../i18n";
import { IconMinus, IconPlus, IconRefresh } from "../icons";
import { Tooltip } from "../overlay";
import { LAND } from "./land";

export interface MapPort {
  code: string;
  name: string;
  lat: number;
  lon: number;
  /** Ports with something that needs attention get a status ring. */
  tone?: "warn" | "block" | "ok";
}

export interface MapVessel {
  id: string;
  name: string;
  /** Lane endpoints (UN/LOCODE of ports in `ports`). */
  from: string;
  to: string;
  /** 0–1 along the lane. */
  progress: number;
  /** Shipment reference(s) on board. */
  label?: string;
  tone?: "warn" | "block";
}

export interface WorldMapProps {
  title: string;
  ports: MapPort[];
  vessels?: MapVessel[];
  /** Extra lanes to draw without a vessel (planned). */
  lanes?: { from: string; to: string }[];
  onSelectPort?: (code: string) => void;
  onSelectVessel?: (id: string) => void;
  selected?: string;
  height?: number;
  className?: string;
}

const W = 1000;
const H = 500;

export function project(lat: number, lon: number): [number, number] {
  return [((lon + 180) / 360) * W, ((90 - lat) / 180) * H];
}

/* point-in-polygon on the land mask → a dot grid computed once */
function parse(d: string): [number, number][] {
  return d
    .replace(/[MZ]/g, "")
    .split("L")
    .map((p) => p.trim().split(/\s+/).map(Number) as [number, number])
    .filter((p) => p.length === 2 && !Number.isNaN(p[0]));
}
const POLYS = LAND.map(parse);
function inside(x: number, y: number, poly: [number, number][]) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
let DOTS: [number, number][] | null = null;
function dots() {
  if (DOTS) return DOTS;
  DOTS = [];
  const step = 7;
  for (let y = 20; y < 420; y += step) for (let x = (y / step) % 2 ? step / 2 : 0; x < W; x += step) if (POLYS.some((p) => inside(x, y, p))) DOTS.push([x, y]);
  return DOTS;
}

/** Quadratic arc between two points, bowed toward the poles (reads like a great circle). */
function arc(a: [number, number], b: [number, number]) {
  const mx = (a[0] + b[0]) / 2;
  const my = (a[1] + b[1]) / 2;
  const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const bow = Math.min(80, dist * 0.22);
  const c: [number, number] = [mx, my - bow];
  return { d: `M${a[0]},${a[1]}Q${c[0]},${c[1]} ${b[0]},${b[1]}`, c };
}
function onArc(a: [number, number], c: [number, number], b: [number, number], t: number): { p: [number, number]; angle: number } {
  const x = (1 - t) ** 2 * a[0] + 2 * (1 - t) * t * c[0] + t ** 2 * b[0];
  const y = (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * c[1] + t ** 2 * b[1];
  const dx = 2 * (1 - t) * (c[0] - a[0]) + 2 * t * (b[0] - c[0]);
  const dy = 2 * (1 - t) * (c[1] - a[1]) + 2 * t * (b[1] - c[1]);
  return { p: [x, y], angle: (Math.atan2(dy, dx) * 180) / Math.PI };
}

const TONE: Record<string, string> = { warn: "var(--color-warn)", block: "var(--color-block)", ok: "var(--color-ok)" };

export function WorldMap({ title, ports, vessels = [], lanes = [], onSelectPort, onSelectVessel, selected, height = 360, className }: WorldMapProps) {
  const t = useUiT();
  const byCode = useMemo(() => new Map(ports.map((p) => [p.code, p])), [ports]);
  // Fit the view to the markers (with padding), within the world.
  const fit = useMemo(() => {
    const pts = ports.map((p) => project(p.lat, p.lon));
    if (!pts.length) return { x: 0, y: 20, w: W, h: 400 };
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const pad = 60;
    let x0 = Math.max(0, Math.min(...xs) - pad);
    let x1 = Math.min(W, Math.max(...xs) + pad);
    let y0 = Math.max(10, Math.min(...ys) - pad);
    let y1 = Math.min(440, Math.max(...ys) + pad);
    // keep a 2.5:1 aspect
    const want = 2.5;
    if ((x1 - x0) / (y1 - y0) > want) {
      const h = (x1 - x0) / want;
      const cy = (y0 + y1) / 2;
      y0 = cy - h / 2;
      y1 = cy + h / 2;
    } else {
      const w = (y1 - y0) * want;
      const cx = (x0 + x1) / 2;
      x0 = cx - w / 2;
      x1 = cx + w / 2;
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }, [ports]);
  const [view, setView] = useState(fit);
  const [prevFit, setPrevFit] = useState(fit);
  if (fit !== prevFit) {
    setPrevFit(fit);
    setView(fit);
  }
  const svgRef = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const drag = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);
  const zoom = (f: number) =>
    setView((v) => {
      const w = Math.min(W * 1.2, Math.max(120, v.w * f));
      const h = w / (v.w / v.h);
      return { x: v.x + (v.w - w) / 2, y: v.y + (v.h - h) / 2, w, h };
    });
  const pan = (dx: number, dy: number) => setView((v) => ({ ...v, x: v.x + dx * v.w, y: v.y + dy * v.h }));
  const onKey = (e: KeyboardEvent) => {
    const m: Record<string, () => void> = { "+": () => zoom(0.8), "=": () => zoom(0.8), "-": () => zoom(1.25), ArrowLeft: () => pan(-0.1, 0), ArrowRight: () => pan(0.1, 0), ArrowUp: () => pan(0, -0.1), ArrowDown: () => pan(0, 0.1), "0": () => setView(fit) };
    if (m[e.key] && e.target === e.currentTarget) {
      e.preventDefault();
      m[e.key]();
    }
  };
  // Marker sizes and strokes stay constant in screen pixels whatever the zoom.
  const scale = size ? Math.max(view.w / size.w, view.h / size.h) : view.w / W;
  const onDown = (e: PointerEvent<SVGSVGElement>) => {
    if ((e.target as Element).closest("[data-marker]")) return;
    drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    const el = svgRef.current;
    if (!d || !el) return;
    const k = view.w / el.clientWidth;
    setView((v) => ({ ...v, x: d.vx - (e.clientX - d.x) * k, y: d.vy - (e.clientY - d.y) * k }));
  };
  const allLanes = [...vessels.map((v) => ({ from: v.from, to: v.to })), ...lanes];

  return (
    <div className={cn("relative overflow-hidden rounded-card border border-hairline bg-sunken", className)} style={{ height }}>
      <div tabIndex={0} onKeyDown={onKey} role="group" aria-label={`${title}. ${t("map.keys")}`} className="size-full outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-action/40">
        <svg
          ref={svgRef}
          viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
          preserveAspectRatio="xMidYMid meet"
          className="size-full cursor-grab touch-none select-none active:cursor-grabbing"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={() => (drag.current = null)}
          onWheel={(e) => {
            if (e.ctrlKey || e.metaKey) zoom(e.deltaY > 0 ? 1.1 : 0.9);
          }}
          role="img"
          aria-label={title}
        >
          <g fill="var(--color-ink-5)" opacity="0.45">
            {dots().map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r={1.6} />
            ))}
          </g>
          {allLanes.map((l, i) => {
            const a = byCode.get(l.from);
            const b = byCode.get(l.to);
            if (!a || !b) return null;
            const { d } = arc(project(a.lat, a.lon), project(b.lat, b.lon));
            return <path key={i} d={d} fill="none" stroke="var(--color-action)" strokeOpacity="0.45" strokeWidth={1.4 * scale} strokeDasharray={`${4 * scale} ${3 * scale}`} />;
          })}
          {ports.map((p) => {
            const [x, y] = project(p.lat, p.lon);
            const on = selected === p.code;
            return (
              <g key={p.code} transform={`translate(${x} ${y}) scale(${scale})`}>
                {p.tone && <circle r="9" fill={TONE[p.tone]} opacity="0.18" />}
                <circle r={on ? 6 : 4.5} fill="var(--color-panel)" stroke={p.tone ? TONE[p.tone] : "var(--color-ink-3)"} strokeWidth="2" />
                <text y="-10" textAnchor="middle" className="fill-ink-3 text-[10px] font-medium" style={{ paintOrder: "stroke", stroke: "var(--color-sunken)", strokeWidth: 3 }}>
                  {p.code}
                </text>
              </g>
            );
          })}
          {vessels.map((v) => {
            const a = byCode.get(v.from);
            const b = byCode.get(v.to);
            if (!a || !b) return null;
            const pa = project(a.lat, a.lon);
            const pb = project(b.lat, b.lon);
            const { c } = arc(pa, pb);
            const { p, angle } = onArc(pa, c, pb, Math.max(0, Math.min(1, v.progress)));
            const on = selected === v.id;
            return (
              <g key={v.id} transform={`translate(${p[0]} ${p[1]}) scale(${scale})`}>
                <circle r={on ? 12 : 10} fill={v.tone ? TONE[v.tone] : "var(--color-action)"} opacity="0.16" />
                <g transform={`rotate(${angle})`}>
                  <path d="M7 0 L-5 -4.5 L-2.5 0 L-5 4.5 Z" fill={v.tone ? TONE[v.tone] : "var(--color-action)"} stroke="var(--color-panel)" strokeWidth="1.5" strokeLinejoin="round" />
                </g>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Focusable overlays for markers (positions from the same projection). */}
      {size && <MarkerButtons ports={ports} vessels={vessels} byCode={byCode} view={view} size={size} onSelectPort={onSelectPort} onSelectVessel={onSelectVessel} />}

      <div className="absolute end-2 top-2 flex flex-col overflow-hidden rounded-control border border-line bg-panel shadow-raise">
        <button type="button" aria-label={t("map.zoomIn")} onClick={() => zoom(0.8)} className="flex size-8 items-center justify-center text-ink-3 hover:bg-subtle max-md:size-11 pointer-coarse:size-11">
          <IconPlus size={14} />
        </button>
        <button type="button" aria-label={t("map.zoomOut")} onClick={() => zoom(1.25)} className="flex size-8 items-center justify-center border-t border-hairline text-ink-3 hover:bg-subtle max-md:size-11 pointer-coarse:size-11">
          <IconMinus size={14} />
        </button>
        <button type="button" aria-label={t("map.reset")} onClick={() => setView(fit)} className="flex size-8 items-center justify-center border-t border-hairline text-ink-3 hover:bg-subtle max-md:size-11 pointer-coarse:size-11">
          <IconRefresh size={13} />
        </button>
      </div>
    </div>
  );
}

function MarkerButtons({ ports, vessels, byCode, view, size, onSelectPort, onSelectVessel }: { ports: MapPort[]; vessels: MapVessel[]; byCode: Map<string, MapPort>; view: { x: number; y: number; w: number; h: number }; size: { w: number; h: number }; onSelectPort?: (c: string) => void; onSelectVessel?: (id: string) => void }) {
  const t = useUiT();
  if (!onSelectPort && !onSelectVessel) return null;
  const cw = size.w;
  const ch = size.h;
  const k = Math.min(cw / view.w, ch / view.h);
  const ox = (cw - view.w * k) / 2;
  const oy = (ch - view.h * k) / 2;
  const toPx = ([x, y]: [number, number]) => [ox + (x - view.x) * k, oy + (y - view.y) * k];
  const items = [
    ...(onSelectPort ? ports.map((p) => ({ key: `p-${p.code}`, label: t("map.port", { name: p.name, code: p.code }), pos: toPx(project(p.lat, p.lon)), onClick: () => onSelectPort(p.code) })) : []),
    ...(onSelectVessel
      ? vessels.flatMap((v) => {
          const a = byCode.get(v.from);
          const b = byCode.get(v.to);
          if (!a || !b) return [];
          const pa = project(a.lat, a.lon);
          const pb = project(b.lat, b.lon);
          const { p } = onArc(pa, arc(pa, pb).c, pb, v.progress);
          return [{ key: `v-${v.id}`, label: t("map.vessel", { name: v.name, from: v.from, to: v.to, pct: Math.round(v.progress * 100), label: v.label ?? "" }), pos: toPx(p), onClick: () => onSelectVessel(v.id) }];
        })
      : []),
  ].filter((i) => i.pos[0] >= 0 && i.pos[0] <= cw && i.pos[1] >= 0 && i.pos[1] <= ch);
  return (
    <>
      {items.map((i) => (
        <Tooltip key={i.key} content={i.label}>
          <button type="button" data-marker aria-label={i.label} onClick={i.onClick} className="absolute size-6 -translate-x-1/2 -translate-y-1/2 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-action max-md:size-11 pointer-coarse:size-11" style={{ left: i.pos[0], top: i.pos[1] }} />
        </Tooltip>
      ))}
    </>
  );
}
