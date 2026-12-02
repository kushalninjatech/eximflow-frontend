/** Query keys for share links (workspace side) and the public view, plus live-update rules. */
import { registerStreamInvalidation } from "@/lib/api/stream/registry";
import type { StreamEvent } from "@/lib/api/stream/types";
import type { ShareLinkFilters } from "./types";

export const shareLinksKeys = {
  all: ["share-links"] as const,
  list: (filters: ShareLinkFilters) => ["share-links", "list", filters] as const,
  /** The public page (no account): its own domain so workspace invalidations never touch it. */
  publicView: (token: string) => ["public-shares", token] as const,
};

export function shareLinkEventKeys(e: Pick<StreamEvent, "type" | "payload">): (readonly unknown[])[] {
  if (!e.type.startsWith("share_link.")) return [];
  return [shareLinksKeys.all];
}

let registered = false;

export function registerShareLinksStream(): void {
  if (registered) return;
  registered = true;
  registerStreamInvalidation("share_link.", (e) => shareLinkEventKeys(e));
}
