import type { Metadata } from "next";
import { CredentialsForm } from "@/components/participant/auth";
import { PortalFrame } from "@/components/participant/frame";
export const metadata: Metadata = { title: "Sign in | InnoFusion 4.0" };
export default function CredentialsPage() {
  return (
    <PortalFrame>
      <CredentialsForm register={false} />
    </PortalFrame>
  );
}
