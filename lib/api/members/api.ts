import type { QueryOf, Schema } from "@/lib/api/core/typed";
import type { Invitation, InvitationCreate, Member, MemberUpdate } from "./logic";

export type InvitationQuery = QueryOf<"/workspace/invitations">;
export type InvitationPage = Schema<"Page_InvitationRead_">;

/** Members and invitations (SET-06, ONB-03). Writes need `members:manage`. */
export interface MembersApi {
  list(): Promise<Member[]>;
  /** Role, status (deactivate = "disabled") and personal approval limit. */
  update(membershipId: string, body: MemberUpdate): Promise<Member>;
  remove(membershipId: string): Promise<void>;
  invitations(query?: InvitationQuery): Promise<InvitationPage>;
  invite(body: InvitationCreate, opts?: { idempotencyKey?: string }): Promise<Invitation>;
  revoke(invitationId: string): Promise<Invitation>;
}
