"use client";

import { useEffect, useState } from "react";
import type { z } from "zod";
import { PortalApiError, requestJson } from "./api";

export function useResource<T>(
  path: `/api/${string}` | null,
  schema: z.ZodType<T>,
  options: {
    interval?: number;
    refresh?: number;
    shouldPoll?: (data: T) => boolean;
  } = {},
) {
  const { interval, refresh = 0, shouldPoll } = options;
  const [state, setState] = useState<{
    path: typeof path;
    revision?: number;
    data?: T;
    error?: unknown;
  }>({ path: null });

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    function schedule() {
      if (interval && !controller.signal.aborted)
        timer = setTimeout(load, interval);
    }
    async function load() {
      if (!path) return;
      try {
        const data = await requestJson(path, schema, {
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setState({ path, revision: refresh, data });
        if (!shouldPoll || shouldPoll(data)) schedule();
      } catch (error) {
        if (controller.signal.aborted) return;
        const denied =
          error instanceof PortalApiError &&
          (error.status === 401 || error.status === 403);
        setState((previous) => ({
          path,
          revision: refresh,
          data: !denied && previous.path === path ? previous.data : undefined,
          error,
        }));
        if (!denied) schedule();
      }
    }
    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [path, schema, interval, refresh, shouldPoll]);

  return state.path === path && path
    ? {
        data: state.data,
        error: state.revision === refresh ? state.error : undefined,
        isCurrent: state.revision === refresh,
      }
    : { data: undefined, error: undefined, isCurrent: false };
}
