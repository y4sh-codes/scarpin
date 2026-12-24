import { acceptInviteInput, teamParams } from "@/modules/teams/schema";

const invitePattern = /^([a-f0-9-]{36})\.([A-Za-z0-9_-]{32})$/i;

export function readInvite(value: string) {
  const candidate = value.trim().split("#invite=").at(-1);
  const parts = candidate && invitePattern.exec(candidate);
  if (!parts) return null;
  const team = teamParams.safeParse({ id: parts[1] });
  const code = acceptInviteInput.safeParse({ invite_code: parts[2] });
  if (!team.success || !code.success) return null;
  return { teamId: team.data.id, code: code.data.invite_code };
}

export function inviteFragment(teamId: string, code: string) {
  return `#invite=${teamId}.${code}`;
}
