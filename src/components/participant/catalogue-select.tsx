"use client";

import { useState } from "react";
import { domainPage, problemPage } from "@/modules/catalogue/schema";
import { errorMessage, requestJson } from "./api";
import { useResource } from "./resource";

const domainOptions = domainPage.transform(({ items, hasMore }) => ({
  items,
  hasMore,
}));
const problemOptions = problemPage.transform(({ items, hasMore }) => ({
  items: items.map((item) => ({ id: item.id, name: item.title })),
  hasMore,
}));

export function CatalogueSelect({ domainId }: { domainId?: string }) {
  const query = domainId
    ? (`/api/problems?domainId=${domainId}&limit=20` as const)
    : "/api/domains?limit=20";
  const schema = domainId ? problemOptions : domainOptions;
  const [refresh, setRefresh] = useState(0);
  const initial = useResource(`${query}&page=1`, schema, { refresh });
  const [extra, setExtra] = useState<{
    items: { id: string; name: string }[];
    page: number;
    hasMore: boolean;
  }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const more = extra?.hasMore ?? initial.data?.hasMore;

  async function next() {
    const page = (extra?.page ?? 1) + 1;
    setBusy(true);
    setError("");
    try {
      const data = await requestJson(`${query}&page=${page}`, schema);
      setExtra({
        page,
        items: [...(extra?.items ?? []), ...data.items],
        hasMore: data.hasMore,
      });
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="portal-stack">
      <label>
        {domainId ? "Problem statement" : "Domain"}
        <select
          name={domainId ? "problemStatementId" : "domain_id"}
          defaultValue=""
          required
          disabled={!initial.data?.items.length}
        >
          <option value="" disabled>
            {initial.data ? "Choose an option" : "Loading…"}
          </option>
          {[...(initial.data?.items ?? []), ...(extra?.items ?? [])].map(
            (item) => (
              <option value={item.id} key={item.id}>
                {item.name}
              </option>
            ),
          )}
        </select>
      </label>
      {initial.data?.items.length === 0 && <p>No published options yet.</p>}
      {initial.error != null && (
        <p role="alert">
          {errorMessage(initial.error)}{" "}
          <button
            type="button"
            className="portal-button"
            onClick={() => setRefresh(refresh + 1)}
          >
            Try again
          </button>
        </p>
      )}
      {more && (
        <button
          type="button"
          className="portal-button"
          disabled={busy}
          onClick={next}
        >
          Load more {domainId ? "problems" : "domains"}
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
