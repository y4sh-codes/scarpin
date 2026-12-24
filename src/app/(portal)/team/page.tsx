import type { Metadata } from "next";
import { TeamDashboard } from "@/components/participant/team";
import { requirePageRole } from "../../auth-guard";

export const metadata: Metadata = { title: "My team | InnoFusion 4.0" };

export default async function TeamPage() {
  await requirePageRole("PARTICIPANT");
  return <TeamDashboard />;
}
