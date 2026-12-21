CREATE TABLE "scan_email_outbox" (
	"file_id" uuid PRIMARY KEY NOT NULL,
	"payload" jsonb NOT NULL,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "submission_files" ADD COLUMN "scan_rejection_reason" varchar;--> statement-breakpoint
ALTER TABLE "submission_files" ADD COLUMN "pdf_metadata" jsonb;--> statement-breakpoint
ALTER TABLE "scan_email_outbox" ADD CONSTRAINT "scan_email_outbox_file_id_submission_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."submission_files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "scan_email_outbox_pending_idx" ON "scan_email_outbox" USING btree ("next_attempt_at","file_id") WHERE "scan_email_outbox"."published_at" is null;