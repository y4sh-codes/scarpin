import { TeamDashboard } from "@/components/participant/team";
import { requirePageRole } from "../../auth-guard";

export default async function DashboardPage() {
  await requirePageRole("PARTICIPANT");
  return <TeamDashboard />;
}
