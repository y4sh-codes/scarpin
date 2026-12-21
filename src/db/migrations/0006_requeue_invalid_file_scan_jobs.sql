UPDATE "file_scan_outbox" AS "outbox"
SET "failed_at" = NULL, "failure_code" = NULL, "next_attempt_at" = now()
FROM "submission_files" AS "file"
JOIN "submissions" AS "submission" ON "submission"."id" = "file"."submission_id"
WHERE "outbox"."file_id" = "file"."id"
  AND "outbox"."published_at" IS NULL
  AND "outbox"."failed_at" IS NOT NULL
  AND "outbox"."failure_code" = 'INVALID_PAYLOAD'
  AND "file"."scan_status" = 'PENDING_SCAN'
  AND "submission"."status" = 'PENDING_SCAN';
