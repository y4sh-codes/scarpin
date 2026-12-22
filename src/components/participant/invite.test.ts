import { expect, test } from "bun:test";
import { inviteFragment, readInvite } from "./invite";

test("reads a pasted invitation and preserves the case-sensitive code", () => {
  const teamId = "9a2fee42-42fa-405a-a232-d31fecb7981d";
  const code = "AbcDeFghIjkLmnOpQrstUvwxYZ12-_34";
  const fragment = inviteFragment(teamId, code);

  expect(readInvite(`${teamId}.${code}`)).toEqual({ teamId, code });
  expect(readInvite(`https://portal.example/sign-in${fragment}`)).toEqual({
    teamId,
    code,
  });
  expect(
    readInvite(`https://portal.example/sign-in?invite=${teamId}.${code}`),
  ).toBeNull();
  expect(readInvite(inviteFragment("invalid-team", code))).toBeNull();
});
