import Link from "next/link";
import { PortalFrame } from "@/components/participant/frame";

export default function UnauthorizedPage() {
  return (
    <PortalFrame>
      <main className="portal-main">
        <div className="portal-panel portal-heading">
          <h1>Sign in to continue</h1>
          <p>Open your InnoFusion account to manage your team or submission.</p>
          <Link href="/sign-in" className="portal-button primary">
            Sign in
          </Link>
        </div>
      </main>
    </PortalFrame>
  );
}
