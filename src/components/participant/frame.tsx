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
      <header className="portal-header">
        <Link href="/" className="portal-brand">
          <Image src="/innofusion/mark.webp" width={34} height={34} alt="" />
          InnoFusion <span>4.0</span>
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
