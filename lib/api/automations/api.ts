import type { AutomationKey } from "@/lib/api/autonomy/catalogue";
import type { CallOpts } from "@/lib/api/autonomy/shared";
import type { AIFeaturesRead, AutomationRead } from "./types";

export interface AutomationsApi {
  /** `GET /automations` (list_automations): every automation with stats, level and policies. */
  list(opts?: CallOpts): Promise<AutomationRead[]>;
  /**
   * Pause or resume an automation: its AI feature switch, `PUT /ai/features/{key}` (set_ai_feature). Admins only;
   * paused, its manual twin carries on. Returns every feature's state.
   */
  setPaused(key: AutomationKey, paused: boolean): Promise<AIFeaturesRead>;
  /** "Pause all automations": the workspace AI switch, `PUT /ai/features/all` (set_ai_feature with key `all`). */
  setAllPaused(paused: boolean): Promise<AIFeaturesRead>;
}
