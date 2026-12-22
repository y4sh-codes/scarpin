import type { Metadata } from "next";
import { SubmissionPortal } from "@/components/participant/submission";
import { requirePageRole } from "../../auth-guard";

export const metadata: Metadata = {
  title: "Project submission | InnoFusion 4.0",
};

export default async function SubmissionPage() {
  const participant = await requirePageRole("PARTICIPANT");
  return <SubmissionPortal userId={participant.id} />;
}
