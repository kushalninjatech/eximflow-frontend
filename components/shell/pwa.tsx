"use client";

/**
 * PWA: registers the service worker (public/sw.js: offline shell + push), and the web-push seam.
 *
 * Push: `subscribeToPush()` asks permission, subscribes with NEXT_PUBLIC_VAPID_PUBLIC_KEY and hands the
 * subscription to the backend. // MOCK: POST /me/push-subscriptions and DELETE /me/push-subscriptions not in
 * openapi.json — the backend sends approvals and deadline pushes once it stores subscriptions.
 */
import { useEffect } from "react";
import { getApiMode, request } from "@/lib/api/core";

const SW_URL = "/sw.js";

function swEnabled(): boolean {
  // Dev servers rebuild constantly; a caching worker there only gets in the way. Opt in with NEXT_PUBLIC_SW=1.
  return typeof navigator !== "undefined" && "serviceWorker" in navigator && (process.env.NODE_ENV === "production" || process.env.NEXT_PUBLIC_SW === "1");
}

export function PwaRegistrar() {
  useEffect(() => {
    if (!swEnabled()) return;
    navigator.serviceWorker.register(SW_URL, { scope: "/", updateViaCache: "none" }).catch(() => {
      // Not fatal: the app works without the worker.
    });
  }, []);
  return null;
}

export type PushState = "unsupported" | "denied" | "off" | "on";

export function pushSupported(): boolean {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = window.atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

const DEMO_KEY = "ef.demo-push";

export async function getPushState(): Promise<PushState> {
  if (!pushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  if (getApiMode() === "mock" || !swEnabled()) {
    try {
      return window.localStorage.getItem(DEMO_KEY) === "on" && Notification.permission === "granted" ? "on" : "off";
    } catch {
      return "off";
    }
  }
  const reg = await navigator.serviceWorker.getRegistration(SW_URL);
  const sub = await reg?.pushManager.getSubscription();
  return sub ? "on" : "off";
}

export async function subscribeToPush(): Promise<PushState> {
  if (!pushSupported()) return "unsupported";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "off";
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (getApiMode() === "mock" || !swEnabled() || !key) {
    try {
      window.localStorage.setItem(DEMO_KEY, "on");
    } catch {
      /* ignore */
    }
    return "on";
  }
  const reg = await navigator.serviceWorker.register(SW_URL, { scope: "/", updateViaCache: "none" });
  await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) });
  // MOCK: POST /me/push-subscriptions not in openapi.json
  await request("/me/push-subscriptions", { method: "POST", body: sub.toJSON() });
  return "on";
}

export async function unsubscribeFromPush(): Promise<PushState> {
  if (!pushSupported()) return "unsupported";
  if (getApiMode() === "mock" || !swEnabled()) {
    try {
      window.localStorage.removeItem(DEMO_KEY);
    } catch {
      /* ignore */
    }
    return "off";
  }
  const reg = await navigator.serviceWorker.getRegistration(SW_URL);
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    // MOCK: DELETE /me/push-subscriptions not in openapi.json
    await request("/me/push-subscriptions", { method: "DELETE", body: { endpoint: sub.endpoint } }).catch(() => undefined);
    await sub.unsubscribe();
  }
  return "off";
}
