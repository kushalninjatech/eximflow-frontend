"use client";

/**
 * Charts, loaded lazily (their code is split from the route bundle). A skeleton of the same height holds the
 * layout while the chunk loads.
 */
import dynamic from "next/dynamic";
import { Skeleton } from "../primitives";
export { Sparkline } from "./sparkline";
export type { Series, ChartBaseProps, DonutProps } from "./charts";

function loading(height = 240) {
  function ChartLoading() {
    return (
      <div style={{ height: height + 40 }} className="flex">
        <Skeleton className="w-full" rounded="card" />
      </div>
    );
  }
  return ChartLoading;
}

export const BarChart = dynamic(() => import("./charts").then((m) => m.BarChart), { loading: loading() });
export const LineChart = dynamic(() => import("./charts").then((m) => m.LineChart), { loading: loading() });
export const AreaChart = dynamic(() => import("./charts").then((m) => m.AreaChart), { loading: loading() });
export const DonutChart = dynamic(() => import("./charts").then((m) => m.DonutChart), { loading: loading(180) });
