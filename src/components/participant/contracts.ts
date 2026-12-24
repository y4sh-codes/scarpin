import { z } from "zod";
import { acceptInviteInput } from "@/modules/teams/schema";

const id = z.uuid();
const member = z.strictObject({
  user_id: id,
  full_name: z.string(),
  team_role: z.enum(["LEADER", "MEMBER"]),
  joined_at: z.iso.datetime(),
});

export const rosterResponse = z.strictObject({
  team: z
    .strictObject({
      team_id: id,
      name: z.string(),
      domain_id: id,
      leader_user_id: id,
      invite_code: acceptInviteInput.shape.invite_code.optional(),
      members: z.array(member).max(4),
    })
    .nullable(),
});

export const createdTeamResponse = z.strictObject({
  team_id: id,
  invite_code: acceptInviteInput.shape.invite_code,
});
export const joinedTeamResponse = member
  .omit({ full_name: true })
  .extend({ team_id: id });
