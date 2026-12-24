import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

export function PortalFrame({
  children,
  participant = false,
  account,
}: {
  children: ReactNode;
  participant?: boolean;
  account?: ReactNode;
}) {
  return (
    <div className="portal-shell">
      <a href="#portal-content" className="skip-link">
        Skip to content
      </a>
      <header className="portal-header">
        <Link href="/" className="portal-brand">
          <Image
            src="/innofusion/figma/if-logo.png"
            width={40}
            height={40}
            alt=""
          />
          <span>
            InnoFusion <b>4.0</b>
          </span>
        </Link>
        <nav aria-label="Main navigation">
          <Link href="/domains">Challenges</Link>
          {participant ? (
            <>
              <Link href="/team">My team</Link>
              <Link href="/submission">Submission</Link>
            </>
          ) : (
            <Link href="/sign-in">Sign in</Link>
          )}
          {account}
        </nav>
      </header>
      {children}
      <footer className="portal-footer">
        InnoFusion 4.0{" "}
        <span>University of Engineering and Management, Kolkata</span>
      </footer>
    </div>
  );
}
