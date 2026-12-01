"use client";

/**
 * Profile and preferences (SH-07): GET/PATCH /me, PUT /me/signature, GET/PUT /me/notification-preferences.
 * http: typed operations. mock: in-memory state seeded from the demo person, so edits stick for the session.
 * (The `me` domain belongs to F0 core; this module only covers what the profile screen edits.)
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { callOp, callOpWithMeta, etagFor, getApiMode, mockResponse, type Schema } from "@/lib/api/core";
import { getSession } from "@/components/shell/standins/session";

export type NotificationPreferences = Schema<"NotificationPreferencesRead">;
export type NotificationKind = Schema<"NotificationKind">;

export interface Profile {
  user_id: string;
  full_name: string;
  email: string;
  phone: string | null;
  language: string | null;
  timezone: string | null;
  has_signature: boolean;
  /** Mock only: preview of the uploaded signature. */
  signature_preview?: string | null;
}

export interface ProfileUpdate {
  full_name?: string | null;
  phone?: string | null;
  language?: string | null;
  timezone?: string | null;
}

// ---------- mock state ----------

let mockProfile: Profile | null = null;
let mockPrefs: NotificationPreferences | null = null;

function seedProfile(): Profile {
  const s = getSession();
  return { user_id: s.user.subject, full_name: s.user.name, email: s.user.email, phone: "+91 98200 41873", language: "en", timezone: s.user.timeZone, has_signature: false, signature_preview: null };
}

const KIND_LABEL: Record<NotificationKind, string> = {
  task_assigned: "Tasks assigned to me",
  task_reminder: "Task reminders",
  mention: "Mentions",
  approval_waiting: "Approvals waiting for me",
  cutoff_near: "Cut-offs and deadlines",
  payment_overdue: "Overdue payments",
  shipment_alert: "Shipment alerts",
  export_ready: "Exports ready to download",
};

function seedPrefs(): NotificationPreferences {
  const kinds = Object.keys(KIND_LABEL) as NotificationKind[];
  return {
    version: 1,
    daily_digest: true,
    digest_hour: 8,
    email_available: true,
    kinds: kinds.map((kind) => ({ kind, label: KIND_LABEL[kind], in_app: true, email: ["approval_waiting", "cutoff_near", "payment_overdue", "mention"].includes(kind) })),
  };
}

export function resetProfileMock(): void {
  mockProfile = null;
  mockPrefs = null;
}

const mock = getApiMode() === "mock";

// ---------- hooks ----------

export const profileKeys = { profile: ["me", "profile"] as const, prefs: ["me", "notification-preferences"] as const };

export function useProfile() {
  return useQuery({
    queryKey: profileKeys.profile,
    queryFn: async (): Promise<Profile> => {
      if (mock) return mockResponse((mockProfile ??= seedProfile()));
      const me = await callOp("me");
      return { user_id: me.user_id, full_name: me.full_name, email: me.email, phone: me.phone ?? null, language: me.language ?? null, timezone: me.timezone ?? null, has_signature: me.has_signature };
    },
  });
}

export function useUpdateProfile() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (body: ProfileUpdate): Promise<Profile> => {
      if (mock) {
        mockProfile = { ...(mockProfile ??= seedProfile()), ...body } as Profile;
        return mockResponse(mockProfile);
      }
      const p = await callOp("update_me", { body });
      return { ...p };
    },
    onSuccess: (p) => {
      client.setQueryData(profileKeys.profile, (old: Profile | undefined) => ({ ...old, ...p }));
      client.invalidateQueries({ queryKey: ["me"] });
    },
  });
}

export function useUploadSignature() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (file: File): Promise<string | null> => {
      if (mock) {
        const url = await new Promise<string>((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(String(r.result));
          r.onerror = () => reject(r.error);
          r.readAsDataURL(file);
        });
        mockProfile = { ...(mockProfile ??= seedProfile()), has_signature: true, signature_preview: url };
        await mockResponse(null);
        return url;
      }
      const form = new FormData();
      form.append("file", file);
      await callOp("put_my_signature", { form });
      return null;
    },
    onSuccess: (url) => client.setQueryData(profileKeys.profile, (old: Profile | undefined) => (old ? { ...old, has_signature: true, signature_preview: url ?? old.signature_preview } : old)),
  });
}

export function useNotificationPreferences() {
  return useQuery({
    queryKey: profileKeys.prefs,
    queryFn: async (): Promise<NotificationPreferences> => {
      if (mock) return mockResponse((mockPrefs ??= seedPrefs()));
      return callOp("get_notification_preferences");
    },
  });
}

export function useSaveNotificationPreferences() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (next: NotificationPreferences): Promise<NotificationPreferences> => {
      const channels = Object.fromEntries(next.kinds.map((k) => [k.kind, { in_app: k.in_app, email: k.email }]));
      if (mock) {
        mockPrefs = { ...next, version: next.version + 1 };
        return mockResponse(mockPrefs);
      }
      const res = await callOpWithMeta("put_notification_preferences", {
        body: { channels, daily_digest: next.daily_digest, digest_hour: next.digest_hour },
        ifMatch: etagFor(next.version),
      });
      return res.data;
    },
    onSuccess: (p) => client.setQueryData(profileKeys.prefs, p),
  });
}
