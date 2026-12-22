import { z } from "zod";

const apiError = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});

export class PortalApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export async function requestJson<T>(
  path: `/api/${string}`,
  schema: z.ZodType<T>,
  options: RequestInit = {},
) {
  const response = await fetch(path, {
    ...options,
    cache: "no-store",
    credentials: "same-origin",
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const details = apiError.safeParse(payload);
    throw new PortalApiError(
      response.status,
      details.success ? details.data.error.code : "REQUEST_FAILED",
      details.success
        ? details.data.error.message
        : "The request failed. Please try again.",
    );
  }
  const parsed = schema.safeParse(payload);
  if (!parsed.success)
    throw new Error("The server returned an unexpected response.");
  return parsed.data;
}

export function postJson<T>(
  path: `/api/${string}`,
  schema: z.ZodType<T>,
  body: object,
  signal?: AbortSignal,
) {
  return requestJson(path, schema, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
}

export function errorMessage(error: unknown) {
  if (error instanceof PortalApiError && error.code === "UNAUTHENTICATED") {
    return "Your session expired. Sign in to continue.";
  }
  return error instanceof Error
    ? error.message
    : "Something went wrong. Please try again.";
}
