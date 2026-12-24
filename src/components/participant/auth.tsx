"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { z } from "zod";
import { signInSchema, signUpSchema } from "@/modules/auth/credential-schema";
import { identitySchema } from "@/modules/auth/identity-schema";
import { errorMessage, postJson } from "./api";
import { inviteFragment, readInvite } from "./invite";

const loginResponse = z.strictObject({ user: identitySchema });
const accountPaths = {
  PARTICIPANT: "/team",
  EVALUATOR: "/workspace",
  ADMIN: "/console",
} as const;
const logoutResponse = z.object({ success: z.literal(true) });

export function CredentialsForm({ register }: { register: boolean }) {
  const [fragment, setFragment] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const invite = readInvite(window.location.hash);
    if (invite) setFragment(inviteFragment(invite.teamId, invite.code));
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    const fields = new FormData(event.currentTarget);
    const credentials = {
      email: fields.get("email"),
      password: fields.get("password"),
    };
    const parsed = register
      ? signUpSchema.safeParse({
          ...credentials,
          fullName: fields.get("fullName"),
          phone: fields.get("phone") || undefined,
        })
      : signInSchema.safeParse(credentials);
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ?? "Check your account details.",
      );
      return;
    }
    setBusy(true);
    try {
      const result = await postJson(
        register ? "/api/auth/sign-up" : "/api/auth/sign-in",
        loginResponse,
        parsed.data,
      );
      const invite = readInvite(window.location.hash);
      const next =
        result.user.role === "PARTICIPANT" && invite
          ? inviteFragment(invite.teamId, invite.code)
          : "";
      window.location.replace(accountPaths[result.user.role] + next);
    } catch (failure) {
      setError(errorMessage(failure));
      setBusy(false);
    }
  }

  return (
    <main
      id="portal-content"
      className="portal-main portal-account"
      tabIndex={-1}
    >
      <div className="portal-account-art" aria-hidden="true" />
      <section className="portal-account-panel" aria-labelledby="account-title">
        <h1 id="account-title">
          {register ? "Create your account" : "Sign in"}
        </h1>
        <p className="portal-account-intro">
          {register
            ? "Register for InnoFusion to create or join a team."
            : "Use your InnoFusion account to open the portal."}
        </p>
        {fragment && (
          <p className="portal-notice">
            You have a team invitation.{" "}
            <Link className="portal-link" href={`/team${fragment}`}>
              Open your team page
            </Link>{" "}
            if you’re already signed in.
          </p>
        )}
        <form className="portal-form" onSubmit={submit} aria-busy={busy}>
          {register && (
            <label>
              Full name
              <input
                name="fullName"
                autoComplete="name"
                required
                maxLength={120}
              />
            </label>
          )}
          <label>
            Email
            <input
              name="email"
              type="email"
              autoComplete={register ? "email" : "username"}
              required
              maxLength={254}
            />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              autoComplete={register ? "new-password" : "current-password"}
              required
              minLength={register ? 8 : undefined}
              maxLength={128}
              aria-describedby={register ? "password-hint" : undefined}
            />
            {register && (
              <span className="portal-optional" id="password-hint">
                Use at least 8 characters.
              </span>
            )}
          </label>
          {register && (
            <label>
              <span>
                Phone <span className="portal-optional">(optional)</span>
              </span>
              <input
                name="phone"
                autoComplete="tel"
                type="tel"
                maxLength={31}
              />
            </label>
          )}
          {error && (
            <p role="alert" className="portal-notice">
              {error}
            </p>
          )}
          <button
            className="portal-button primary"
            type="submit"
            disabled={busy}
          >
            {busy ? "Please wait…" : register ? "Create account" : "Sign in"}
          </button>
        </form>
        <p className="portal-account-switch">
          {register ? "Already have an account?" : "New to InnoFusion?"}{" "}
          <Link
            className="portal-link"
            href={(register ? "/sign-in" : "/sign-up") + fragment}
          >
            {register ? "Sign in" : "Create an account"}
          </Link>
        </p>
      </section>
    </main>
  );
}

export function SignOut() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function signOut() {
    setBusy(true);
    setError("");
    try {
      await postJson("/api/auth/sign-out", logoutResponse, {});
      router.replace("/sign-in");
      router.refresh();
    } catch (failure) {
      setError(errorMessage(failure));
      setBusy(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className="portal-button"
        disabled={busy}
        onClick={signOut}
      >
        Sign out
      </button>
      {error && <span role="alert">{error}</span>}
    </>
  );
}
