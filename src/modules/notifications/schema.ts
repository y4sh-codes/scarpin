import { z } from "zod";
import { rejectionReason } from "../submissions/scan-artifact";
import { fileScanJob } from "../submissions/scan-job";

const common = {
  version: z.literal(1),
  deliveryKey: z.string().max(150),
  fileId: z.uuid(),
  submissionId: z.uuid(),
  recipientUserId: z.uuid(),
  correlationId: z.uuid(),
  traceparent: fileScanJob.shape.traceparent,
};

export const scanEmailJob = z
  .discriminatedUnion("template", [
    z.strictObject({ ...common, template: z.literal("submission-clean") }),
    z.strictObject({
      ...common,
      template: z.literal("file-rejected"),
      reason: rejectionReason,
    }),
  ])
  .refine(
    (job) =>
      job.deliveryKey ===
      `${job.template}:${job.fileId}:${job.recipientUserId}`,
    {
      path: ["deliveryKey"],
      message:
        "The delivery key must identify this template, file and recipient.",
    },
  );

export type ScanEmailJob = z.infer<typeof scanEmailJob>;

const recipient = {
  version: common.version,
  deliveryKey: common.deliveryKey,
  recipientUserId: common.recipientUserId,
  correlationId: common.correlationId,
  traceparent: common.traceparent,
};

const participantEmailJob = z
  .discriminatedUnion("template", [
    z.strictObject({
      ...recipient,
      template: z.literal("registration-confirmation"),
    }),
    z.strictObject({
      ...recipient,
      template: z.literal("team-joined"),
      teamId: z.uuid(),
    }),
    z.strictObject({
      ...recipient,
      template: z.literal("evaluator-assignment"),
      assignmentId: z.uuid(),
    }),
  ])
  .refine(
    (job) => {
      const reference =
        job.template === "team-joined"
          ? `:${job.teamId}`
          : job.template === "evaluator-assignment"
            ? `:${job.assignmentId}`
            : "";
      return (
        job.deliveryKey === `${job.template}${reference}:${job.recipientUserId}`
      );
    },
    {
      path: ["deliveryKey"],
      message: "The delivery key must identify this event and recipient.",
    },
  );

export const emailJob = z.union([scanEmailJob, participantEmailJob]);
export type EmailJob = z.infer<typeof emailJob>;
