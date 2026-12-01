"use client";

/** The world map, loaded lazily (its land mask and code stay out of route bundles until used). */
import dynamic from "next/dynamic";
import { Skeleton } from "../primitives";
export type { MapPort, MapVessel, WorldMapProps } from "./world-map";

export const WorldMap = dynamic(() => import("./world-map").then((m) => m.WorldMap), {
  ssr: false,
  loading: () => <Skeleton className="h-[360px] w-full" rounded="card" />,
});
