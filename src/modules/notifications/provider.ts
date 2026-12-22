import { z } from "zod";

type EmailRequest = {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
};

const accepted = z.object({ id: z.string().min(1).max(128) });

export function createResendSender(
  apiKey: string,
  request: (url: string, init: RequestInit) => Promise<Response> = fetch,
) {
  return async (email: EmailRequest, key: string, signal: AbortSignal) => {
    try {
      const response = await request("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": key,
        },
        redirect: "error",
        body: JSON.stringify(email),
        signal: AbortSignal.any([signal, AbortSignal.timeout(4000)]),
      });
      if (response.ok) {
        return {
          kind: "sent" as const,
          id: accepted.parse(await response.json()).id,
        };
      }

      // Drain the response without logging provider content or recipient data.
      await response.body?.cancel().catch(() => {});
      if (
        [408, 409, 425, 429].includes(response.status) ||
        response.status >= 500
      ) {
        const header = response.headers.get("retry-after") ?? "";
        const seconds = Number(header);
        return {
          kind: "retry" as const,
          providerStatus: response.status,
          retryAfter:
            Number.isSafeInteger(seconds) && seconds > 0 ? seconds : undefined,
        };
      }

      // Provider authentication and permissions can be corrected by an operator.
      if (response.status === 401 || response.status === 403) {
        return {
          kind: "retry" as const,
          providerStatus: response.status,
          retryAfter: 300,
        };
      }
      return { kind: "terminal" as const, reason: "PROVIDER_REJECTED" };
    } catch {
      return { kind: "retry" as const, retryAfter: undefined };
    }
  };
}
