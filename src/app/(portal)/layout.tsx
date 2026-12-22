import { SignOut } from "@/components/participant/auth";
import { PortalFrame } from "@/components/participant/frame";
import type { ReactNode } from "react";
import { requirePageRole } from "../auth-guard";

export default async function PortalLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requirePageRole("PARTICIPANT");
  return (
    <PortalFrame participant account={<SignOut />}>
      {children}
    </PortalFrame>
  );
}
