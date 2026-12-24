"use client";

import Link from "next/link";
import { useState } from "react";
import { domainPage, problemPage } from "@/modules/catalogue/schema";
import { errorMessage } from "./api";
import { useResource } from "./resource";

export function Catalogue() {
  const [selected, setSelected] = useState<string | null>(null);
  const [domainNumber, setDomainNumber] = useState(1);
  const [problemNumber, setProblemNumber] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const domains = useResource(
    `/api/domains?page=${domainNumber}&limit=12`,
    domainPage,
    { refresh },
  );
  const activeDomain = domains.data?.items.find(
    (domain) => domain.id === selected,
  );
  const problems = useResource(
    activeDomain
      ? `/api/problems?domainId=${activeDomain.id}&page=${problemNumber}&limit=6`
      : null,
    problemPage,
    { refresh },
  );
  const failure = domains.error ?? problems.error;

  function changeDomainPage(page: number) {
    setDomainNumber(page);
    setSelected(null);
    setProblemNumber(1);
  }

  return (
    <main id="portal-content" className="portal-main" tabIndex={-1}>
      <section className="portal-hero">
        <div className="portal-hero-content">
          <h1>Find your challenge.</h1>
          <p>
            Explore the published domains and problem statements for
            InnoFusion’s 30-hour hackathon.
          </p>
          <Link href="/sign-up" className="portal-button primary">
            Create an account <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </section>
      <section className="portal-catalogue" aria-label="Challenge browser">
        <aside className="portal-panel portal-domain-list">
          <h2>Domains</h2>
          {!domains.data && !domains.error && (
            <p role="status">Loading domains…</p>
          )}
          {domains.data?.items.length === 0 && (
            <p>No domains are published yet.</p>
          )}
          {domains.data?.items.map((domain) => (
            <button
              type="button"
              className="portal-domain"
              key={domain.id}
              aria-pressed={selected === domain.id}
              onClick={() => {
                setSelected(domain.id);
                setProblemNumber(1);
              }}
            >
              <span>{domain.name}</span>
              <span aria-hidden="true">→</span>
            </button>
          ))}
          {(domainNumber > 1 || domains.data?.hasMore) && (
            <div className="portal-actions">
              <button
                className="portal-button"
                type="button"
                disabled={domainNumber === 1}
                onClick={() => changeDomainPage(domainNumber - 1)}
              >
                Previous
              </button>
              <button
                className="portal-button"
                type="button"
                disabled={!domains.data?.hasMore}
                onClick={() => changeDomainPage(domainNumber + 1)}
              >
                Next
              </button>
            </div>
          )}
        </aside>
        <div className="portal-stack">
          {failure != null && (
            <div className="portal-notice" role="alert">
              <p>{errorMessage(failure)}</p>
              <button
                className="portal-button"
                type="button"
                onClick={() => setRefresh(refresh + 1)}
              >
                Try again
              </button>
            </div>
          )}
          {!activeDomain && (
            <div className="portal-panel">
              <h2>Problem statements</h2>
              <p>Select a domain to browse its published challenges.</p>
            </div>
          )}
          {activeDomain && (
            <>
              <div className="portal-panel portal-domain-intro">
                <h2>{activeDomain.name}</h2>
                <p>{activeDomain.description}</p>
              </div>
              {!problems.data && !problems.error && (
                <p role="status">Loading problems…</p>
              )}
              {problems.data?.items.length === 0 && (
                <p>No problem statements are published for this domain yet.</p>
              )}
              {problems.data?.items.map((problem) => (
                <article
                  key={problem.id}
                  className="portal-panel portal-problem"
                >
                  {problem.referenceCode && (
                    <p className="portal-kicker">{problem.referenceCode}</p>
                  )}
                  <h3>{problem.title}</h3>
                  <p>{problem.description}</p>
                </article>
              ))}
              {(problemNumber > 1 || problems.data?.hasMore) && (
                <div className="portal-actions">
                  <button
                    className="portal-button"
                    type="button"
                    disabled={problemNumber === 1}
                    onClick={() => setProblemNumber(problemNumber - 1)}
                  >
                    Previous problems
                  </button>
                  <button
                    className="portal-button"
                    type="button"
                    disabled={!problems.data?.hasMore}
                    onClick={() => setProblemNumber(problemNumber + 1)}
                  >
                    More problems
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </main>
  );
}
