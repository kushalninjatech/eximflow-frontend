import { request } from "@/lib/api/core/http";
import type { OnboardingApi, OnboardingState } from "./api";

export const onboardingHttp: OnboardingApi = {
  // MOCK: GET /workspace/onboarding not in openapi.json (wizard progress, skips, trade lanes, checklist)
  state: () => request<OnboardingState>("/workspace/onboarding"),
  // MOCK: PATCH /workspace/onboarding not in openapi.json
  update: (patch, ifMatch) => request<OnboardingState>("/workspace/onboarding", { method: "PATCH", body: patch, ifMatch }),
};
