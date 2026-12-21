DROP INDEX "file_scan_outbox_pending_idx";--> statement-breakpoint
DROP INDEX "scan_email_outbox_pending_idx";--> statement-breakpoint
ALTER TABLE "file_scan_outbox" ADD COLUMN "failed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "file_scan_outbox" ADD COLUMN "failure_code" varchar;--> statement-breakpoint
ALTER TABLE "scan_email_outbox" ADD COLUMN "failed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "scan_email_outbox" ADD COLUMN "failure_code" varchar;--> statement-breakpoint
CREATE INDEX "file_scan_outbox_pending_idx" ON "file_scan_outbox" USING btree ("next_attempt_at","file_id") WHERE "file_scan_outbox"."published_at" is null and "file_scan_outbox"."failed_at" is null;--> statement-breakpoint
CREATE INDEX "scan_email_outbox_pending_idx" ON "scan_email_outbox" USING btree ("next_attempt_at","file_id") WHERE "scan_email_outbox"."published_at" is null and "scan_email_outbox"."failed_at" is null;