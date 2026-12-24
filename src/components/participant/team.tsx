"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { createTeamInput } from "@/modules/teams/schema";
import { errorMessage, PortalApiError, postJson } from "./api";
import { CatalogueSelect } from "./catalogue-select";
import {
  createdTeamResponse,
  joinedTeamResponse,
  rosterResponse,
} from "./contracts";
import { inviteFragment, readInvite } from "./invite";
import { useResource } from "./resource";

export function TeamDashboard() {
  const [refresh, setRefresh] = useState(0);
  const roster = useResource("/api/teams/me", rosterResponse, {
    refresh,
    interval: 6000,
  });
  const [invite, setInvite] = useState("");
  const [error, setError] = useState("");
  const [createError, setCreateError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const team = roster.data?.team;

  useEffect(() => {
    const pending = readInvite(window.location.hash);
    if (pending) {
      setInvite(`${pending.teamId}.${pending.code}`);
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname + window.location.search,
      );
    }
  }, []);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const parsed = createTeamInput.safeParse({
      name: fields.get("name"),
      domain_id: fields.get("domain_id"),
    });
    if (!parsed.success) {
      setCreateError("Enter a team name and select a published domain.");
      return;
    }
    setBusy(true);
    setCreateError("");
    try {
      await postJson("/api/teams", createdTeamResponse, parsed.data);
      dialog.current?.close();
      setRefresh((value) => value + 1);
    } catch (failure) {
      setCreateError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  async function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = readInvite(invite);
    if (!parsed) {
      setError("Paste the full invite code or link from your team leader.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await postJson(
        `/api/teams/${parsed.teamId}/members/accept`,
        joinedTeamResponse,
        { invite_code: parsed.code },
      );
      setInvite("");
      setRefresh((value) => value + 1);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setFeedback(`${label} copied.`);
    } catch {
      setFeedback(
        label === "Invite link"
          ? "Clipboard unavailable. You can share the invite code shown here."
          : "Clipboard unavailable. Select and copy the code.",
      );
    }
  }

  return (
    <main id="portal-content" className="portal-main" tabIndex={-1}>
      <div className="portal-heading">
        <h1>{team ? team.name : "My team"}</h1>
        <p>
          {team
            ? `${team.members.length} of 4 members`
            : "Create a team for a published domain or join a teammate’s invitation."}
        </p>
      </div>
      {roster.error != null && (
        <div className="portal-notice" role="alert">
          <p>{errorMessage(roster.error)}</p>
          {roster.error instanceof PortalApiError &&
          roster.error.status === 401 ? (
            <Link className="portal-button" href="/sign-in">
              Sign in
            </Link>
          ) : (
            <button
              type="button"
              className="portal-button"
              onClick={() => setRefresh(refresh + 1)}
            >
              Retry roster
            </button>
          )}
        </div>
      )}
      {!roster.data && roster.error == null && (
        <p role="status">Loading your team…</p>
      )}
      {roster.data?.team === null && (
        <div className="portal-workspace">
          <section className="portal-panel">
            <h2>Create a team</h2>
            <p>Choose a domain and invite up to three teammates.</p>
            <button
              type="button"
              className="portal-button primary portal-spaced"
              onClick={() => {
                setCreateError("");
                dialog.current?.showModal();
              }}
            >
              Create team
            </button>
          </section>
          <section className="portal-panel">
            <h2>Join a team</h2>
            <form className="portal-form" onSubmit={join}>
              <label>
                Invite code or link
                <input
                  value={invite}
                  onChange={(event) => setInvite(event.target.value)}
                  autoComplete="off"
                  required
                />
              </label>
              {error && (
                <p role="alert" className="portal-notice">
                  {error}
                </p>
              )}
              <button
                type="submit"
                className="portal-button primary"
                disabled={busy}
              >
                {busy ? "Working…" : "Join team"}
              </button>
            </form>
          </section>
        </div>
      )}
      {team && (
        <div className="portal-workspace">
          <aside className="portal-stack">
            {team.invite_code && (
              <section className="portal-panel">
                <h2>Invite teammates</h2>
                <label className="portal-stack">
                  Invite code
                  <input
                    className="portal-copy-input"
                    readOnly
                    value={`${team.team_id}.${team.invite_code}`}
                  />
                </label>
                <div className="portal-actions portal-spaced">
                  <button
                    type="button"
                    className="portal-button"
                    onClick={() =>
                      copy(`${team.team_id}.${team.invite_code}`, "Invite code")
                    }
                  >
                    Copy code
                  </button>
                  <button
                    type="button"
                    className="portal-button"
                    onClick={() => {
                      if (team.invite_code)
                        void copy(
                          `${window.location.origin}/sign-in${inviteFragment(team.team_id, team.invite_code)}`,
                          "Invite link",
                        );
                    }}
                  >
                    Copy link
                  </button>
                </div>
                <p role="status">{feedback}</p>
              </section>
            )}
            <section className="portal-panel">
              <h2>Submission</h2>
              <Link href="/submission" className="portal-button primary">
                Open submission
              </Link>
            </section>
          </aside>
          <section className="portal-panel">
            <h2>Roster</h2>
            <ul className="portal-roster" aria-label="Four team slots">
              {["one", "two", "three", "four"].map((slot, index) => {
                const member = team.members[index];
                return (
                  <li key={slot} className={member ? "" : "vacant"}>
                    <span className="portal-avatar" aria-hidden="true">
                      {member?.full_name.trim().charAt(0).toUpperCase() || "+"}
                    </span>
                    <div>
                      <strong>{member?.full_name ?? "Open slot"}</strong>
                      <p>
                        {member
                          ? member.team_role === "LEADER"
                            ? "Team leader"
                            : "Member"
                          : "Available"}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      )}
      {roster.data?.team === null && (
        <dialog
          ref={dialog}
          className="portal-dialog"
          aria-labelledby="create-team-title"
        >
          <div className="portal-panel">
            <div className="portal-actions portal-between">
              <h2 id="create-team-title">Create a team</h2>
              <button
                type="button"
                className="portal-button"
                onClick={() => dialog.current?.close()}
              >
                Close
              </button>
            </div>
            <form className="portal-form" onSubmit={create}>
              <label>
                Team name
                <input name="name" maxLength={120} required />
              </label>
              <CatalogueSelect />
              {createError && (
                <p role="alert" className="portal-notice">
                  {createError}
                </p>
              )}
              <button
                type="submit"
                className="portal-button primary"
                disabled={busy}
              >
                {busy ? "Creating…" : "Create team"}
              </button>
            </form>
          </div>
        </dialog>
      )}
    </main>
  );
}
