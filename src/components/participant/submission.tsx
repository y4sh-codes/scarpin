"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useRef, useState } from "react";
import type { z } from "zod";
import { errorMessage, PortalApiError } from "./api";
import { CatalogueSelect } from "./catalogue-select";
import { rosterResponse } from "./contracts";
import { useResource } from "./resource";
import {
  type Completion,
  finalizeUpload,
  stageUpload,
  submissionDetails,
  submissionStatusResponse,
} from "./upload";

type Status = NonNullable<
  z.output<typeof submissionStatusResponse>["submission"]
>;
const labels: Record<Status["status"], { label: string; message: string }> = {
  PENDING_SCAN: {
    label: "Pending scan",
    message: "Your file has been received and is awaiting verification.",
  },
  SUBMITTED: {
    label: "Submitted",
    message:
      "Your file passed verification and your project has been submitted.",
  },
  REJECTED: {
    label: "Rejected",
    message:
      "Your file did not pass verification. Contact the event organizers for help.",
  },
  EVALUATED: {
    label: "Evaluated",
    message: "Your submission has been evaluated.",
  },
};
function pollUntilVerdict(data: z.output<typeof submissionStatusResponse>) {
  return data.submission === null || data.submission.status === "PENDING_SCAN";
}

export function SubmissionPortal({ userId }: { userId: string }) {
  const [refresh, setRefresh] = useState(0);
  const roster = useResource("/api/teams/me", rosterResponse, {
    interval: 10000,
    refresh,
  });
  const team = roster.data?.team;
  const status = useResource(
    team ? `/api/submissions/status?teamId=${team.team_id}` : null,
    submissionStatusResponse,
    { interval: 5000, refresh, shouldPoll: pollUntilVerdict },
  );
  const [completed, setCompleted] = useState<{
    teamId: string;
    status: Status;
  }>();
  const current =
    status.data?.submission ??
    (completed?.teamId === team?.team_id ? completed?.status : undefined);
  const unavailable = roster.error ?? status.error;
  const canSubmit =
    team?.leader_user_id === userId &&
    status.isCurrent &&
    status.data?.submission === null &&
    !current &&
    unavailable == null;
  const [stage, setStage] = useState<
    "idle" | "preparing" | "uploading" | "finalizing"
  >("idle");
  const [percent, setPercent] = useState(0);
  const [retry, setRetry] = useState<Completion>();
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);

  useEffect(() => () => active.current?.abort(), []);

  async function finish(completion: Completion, signal: AbortSignal) {
    setStage("finalizing");
    const result = await finalizeUpload(completion, signal);
    if (signal.aborted) return;
    setCompleted({ teamId: completion.teamId, status: result });
    setRetry(undefined);
    setRefresh((value) => value + 1);
  }

  function handleCompletionError(failure: unknown) {
    setError(errorMessage(failure));
    if (!(failure instanceof PortalApiError)) return;
    switch (failure.code) {
      case "SUBMISSION_DEADLINE_PASSED":
      case "UPLOAD_EXPIRED":
      case "UPLOAD_NOT_FOUND":
        setRetry(undefined);
        break;
      case "SUBMISSION_EXISTS":
        setRetry(undefined);
        setRefresh((value) => value + 1);
        break;
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit || active.current) return;
    const fields = new FormData(event.currentTarget);
    const details = submissionDetails.safeParse({
      teamId: team.team_id,
      problemStatementId: fields.get("problemStatementId"),
      projectTitle: fields.get("projectTitle"),
      abstract: fields.get("abstract"),
      description: fields.get("description"),
    });
    const file = fields.get("file");
    if (!details.success || !(file instanceof File)) {
      setError("Complete the project details and select an allowed file.");
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    setStage("preparing");
    setError("");
    setPercent(0);
    try {
      const completion = await stageUpload(
        details.data,
        file,
        (progress) => {
          if (!controller.signal.aborted) {
            setStage("uploading");
            setPercent(progress);
          }
        },
        controller.signal,
      );
      controller.signal.throwIfAborted();
      setRetry(completion);
      await finish(completion, controller.signal);
    } catch (failure) {
      if (!controller.signal.aborted) handleCompletionError(failure);
    } finally {
      active.current = null;
      if (!controller.signal.aborted) setStage("idle");
    }
  }

  async function retryCompletion() {
    if (
      !retry ||
      retry.teamId !== team?.team_id ||
      team.leader_user_id !== userId ||
      active.current
    )
      return;
    const controller = new AbortController();
    active.current = controller;
    setError("");
    try {
      await finish(retry, controller.signal);
    } catch (failure) {
      if (!controller.signal.aborted) handleCompletionError(failure);
    } finally {
      active.current = null;
      if (!controller.signal.aborted) setStage("idle");
    }
  }

  return (
    <main id="portal-content" className="portal-main" tabIndex={-1}>
      <div className="portal-heading">
        <h1>Project submission</h1>
        {team && <p>{team.name}</p>}
      </div>
      {unavailable != null && (
        <div className="portal-notice" role="alert">
          <p>{errorMessage(unavailable)}</p>
          {unavailable instanceof PortalApiError &&
          unavailable.status === 401 ? (
            <Link href="/sign-in" className="portal-button">
              Sign in
            </Link>
          ) : (
            <button
              type="button"
              className="portal-button"
              onClick={() => setRefresh(refresh + 1)}
            >
              Retry status
            </button>
          )}
        </div>
      )}
      {roster.data?.team === null && (
        <section className="portal-panel">
          <h2>Join a team first</h2>
          <p>Every InnoFusion project is submitted by a team leader.</p>
          <Link href="/team" className="portal-button primary portal-spaced">
            Open team dashboard
          </Link>
        </section>
      )}
      {unavailable == null &&
        (!roster.data || (team && !current && !status.isCurrent)) && (
          <p role="status">Loading submission status…</p>
        )}
      {team && current && (
        <section
          className="portal-panel portal-submission-card"
          aria-live="polite"
        >
          <p className="portal-kicker">Submission status</p>
          <h2>
            <span className={`portal-status ${current.status.toLowerCase()}`}>
              {labels[current.status].label}
            </span>
          </h2>
          <p>{labels[current.status].message}</p>
          <Link href="/team" className="portal-button portal-spaced">
            Back to team
          </Link>
        </section>
      )}
      {team &&
        status.isCurrent &&
        status.data?.submission === null &&
        !current &&
        team.leader_user_id !== userId && (
          <section
            className="portal-panel portal-submission-card"
            aria-live="polite"
          >
            <h2>Awaiting submission</h2>
            <p>
              Your team leader will upload the project. Its status will appear
              here.
            </p>
          </section>
        )}
      {canSubmit && (
        <div className="portal-workspace portal-submission-workspace">
          <aside className="portal-panel">
            <h2>File requirements</h2>
            <p>PDF, PPT, or PPTX. Maximum 10 MiB.</p>
            <p className="portal-spaced">
              Each team can submit one project. Keep this page open while your
              file uploads.
            </p>
          </aside>
          <section className="portal-panel">
            <h2>Project details</h2>
            <form className="portal-form" onSubmit={submit}>
              <fieldset
                className="portal-fieldset"
                disabled={stage !== "idle" || Boolean(retry)}
              >
                <CatalogueSelect
                  key={team.domain_id}
                  domainId={team.domain_id}
                />
                <label>
                  Project title
                  <input name="projectTitle" maxLength={160} required />
                </label>
                <label>
                  Abstract
                  <textarea name="abstract" maxLength={2000} required />
                </label>
                <label>
                  Description
                  <textarea
                    name="description"
                    rows={5}
                    maxLength={5000}
                    required
                  />
                </label>
                <label>
                  Project file
                  <input
                    name="file"
                    type="file"
                    accept=".pdf,.ppt,.pptx"
                    required
                  />
                </label>
              </fieldset>
              {stage !== "idle" && (
                <div className="portal-stack" role="status">
                  <span>
                    {stage === "preparing"
                      ? "Preparing file…"
                      : stage === "uploading"
                        ? `Uploading… ${percent}%`
                        : "Finalizing submission…"}
                  </span>
                  {stage === "uploading" && (
                    <progress
                      aria-label="Upload progress"
                      value={percent}
                      max={100}
                    />
                  )}
                </div>
              )}
              {error && (
                <p role="alert" className="portal-notice">
                  {error}
                </p>
              )}
              {retry ? (
                <button
                  type="button"
                  disabled={stage !== "idle"}
                  className="portal-button primary"
                  onClick={retryCompletion}
                >
                  Retry finalization
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={stage !== "idle"}
                  className="portal-button primary"
                >
                  Upload and submit
                </button>
              )}
            </form>
          </section>
        </div>
      )}
    </main>
  );
}
