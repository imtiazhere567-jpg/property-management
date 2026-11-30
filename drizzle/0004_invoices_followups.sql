ALTER TABLE "charges" ADD COLUMN "invoice_no" text;--> statement-breakpoint
ALTER TABLE "charges" ADD COLUMN "invoice_sent_on" text;--> statement-breakpoint
ALTER TABLE "charges" ADD COLUMN "follow_ups_sent" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "charges" ADD COLUMN "last_follow_up_on" text;--> statement-breakpoint
ALTER TABLE "charges" ADD COLUMN "balance_reminder_on" text;--> statement-breakpoint
ALTER TABLE "charges" ADD COLUMN "balance_reminder_sent" boolean DEFAULT false NOT NULL;