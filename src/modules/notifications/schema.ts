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
