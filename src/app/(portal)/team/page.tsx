import type { Metadata } from "next";
import { TeamDashboard } from "@/components/participant/team";
export const metadata: Metadata = { title: "My team | InnoFusion 4.0" };

export default function TeamPage() {
  return <TeamDashboard />;
}
