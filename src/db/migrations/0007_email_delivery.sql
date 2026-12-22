CREATE TABLE "email_deliveries" (
	"delivery_key" varchar(150) PRIMARY KEY NOT NULL,
	"request_fingerprint" varchar(64) NOT NULL,
	"first_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone,
	"provider_id" varchar(128),
	"failure_code" varchar(64)
);
--> statement-breakpoint
CREATE TABLE "notification_outbox" (
	"delivery_key" varchar(150) PRIMARY KEY NOT NULL,
	"correlation_id" uuid NOT NULL,
	"payload" jsonb NOT NULL,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"failure_code" varchar
);
--> statement-breakpoint
CREATE INDEX "notification_outbox_pending_idx" ON "notification_outbox" USING btree ("next_attempt_at","delivery_key") WHERE "notification_outbox"."published_at" is null and "notification_outbox"."failed_at" is null;