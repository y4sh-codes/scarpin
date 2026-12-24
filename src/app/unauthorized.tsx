import Link from "next/link";
import { PortalFrame } from "@/components/participant/frame";

export default function UnauthorizedPage() {
  return (
    <PortalFrame>
      <main id="portal-content" className="portal-main" tabIndex={-1}>
        <div className="portal-panel portal-heading">
          <h1>Sign in to continue</h1>
          <p>Use your InnoFusion account to access this page.</p>
          <Link href="/sign-in" className="portal-button primary">
            Sign in
          </Link>
        </div>
      </main>
    </PortalFrame>
  );
}
