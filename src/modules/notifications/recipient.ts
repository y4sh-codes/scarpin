import { and, eq } from "drizzle-orm";
import { z } from "zod";
import type { openDatabase } from "../../db";
import {
  evaluatorAssignments,
  notificationOutbox,
  scanEmailOutbox,
  teamMembers,
  teams,
  users,
} from "../../db/schema";
import { type EmailJob, scanEmailJob } from "./schema";

export async function resolveRecipient(
  db: ReturnType<typeof openDatabase>["db"],
  job: EmailJob,
) {
  const [person] = await db
    .select({
      email: users.email,
      name: users.fullName,
      role: users.globalRole,
    })
    .from(users)
    .where(and(eq(users.id, job.recipientUserId), eq(users.status, "ACTIVE")));
  const address = z.email().max(254).safeParse(person?.email);
  if (!person || !address.success) return;
  const recipient = { email: address.data, name: person.name };

  switch (job.template) {
    case "submission-clean":
    case "file-rejected": {
      const [source] = await db
        .select({ payload: scanEmailOutbox.payload })
        .from(scanEmailOutbox)
        .where(eq(scanEmailOutbox.fileId, job.fileId));
      const stored = scanEmailJob.safeParse(source?.payload);
      if (
        !stored.success ||
        stored.data.deliveryKey !== job.deliveryKey ||
        stored.data.submissionId !== job.submissionId
      )
        return;
      if (
        job.template === "file-rejected" &&
        (stored.data.template !== job.template ||
          stored.data.reason !== job.reason)
      )
        return;
      return recipient;
    }
    case "team-joined": {
      if (person.role !== "PARTICIPANT") return;
      const [team] = await db
        .select({ teamName: teams.name })
        .from(teamMembers)
        .innerJoin(teams, eq(teams.id, teamMembers.teamId))
        .where(
          and(
            eq(teamMembers.teamId, job.teamId),
            eq(teamMembers.userId, job.recipientUserId),
            eq(teamMembers.teamRole, "MEMBER"),
            eq(teams.status, "ACTIVE"),
          ),
        );
      return team && { ...recipient, ...team };
    }
    case "registration-confirmation": {
      if (person.role !== "PARTICIPANT") return;
      const [event] = await db
        .select({ key: notificationOutbox.deliveryKey })
        .from(notificationOutbox)
        .where(eq(notificationOutbox.deliveryKey, job.deliveryKey));
      return event && recipient;
    }
    case "evaluator-assignment": {
      if (person.role !== "EVALUATOR") return;
      const [assignment] = await db
        .select({ id: evaluatorAssignments.id })
        .from(evaluatorAssignments)
        .where(
          and(
            eq(evaluatorAssignments.id, job.assignmentId),
            eq(evaluatorAssignments.evaluatorUserId, job.recipientUserId),
            eq(evaluatorAssignments.status, "ASSIGNED"),
          ),
        );
      return assignment && recipient;
    }
  }
}
