"use client";

/**
 * Is the AI layer on? http: GET /ai/features → `enabled`. mock: the AI module's mock when it registers one,
 * otherwise a demo switch (on by default; `?ai=off` / `?ai=on` flips it for the demo and AI-off tests).
 */
import { useEffect } from "react";
import { getApiMode, hasMockOp } from "@/lib/api/core";
import { useOp } from "@/lib/api/core/hooks";
import { createStore } from "./standins/store";

const demoAi = createStore<boolean>("ef.demo-ai", true);

export function setDemoAi(on: boolean): void {
  demoAi.set(on);
}

export function useAiEnabled(): boolean {
  const useServer = getApiMode() === "http" || hasMockOp("list_ai_features");
  const q = useOp("list_ai_features", undefined, { enabled: useServer, staleTime: 5 * 60_000 });
  const demo = demoAi.use();
  if (useServer) return q.data?.enabled ?? false;
  return demo;
}

/** Reads `?ai=on|off` once (mock mode only). */
export function useAiQueryParam(): void {
  useEffect(() => {
    if (getApiMode() !== "mock") return;
    const v = new URLSearchParams(window.location.search).get("ai");
    if (v === "off") setDemoAi(false);
    if (v === "on") setDemoAi(true);
  }, []);
}
