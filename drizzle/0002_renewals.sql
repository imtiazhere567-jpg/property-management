CREATE TABLE "renewal_offers" (
	"id" text PRIMARY KEY NOT NULL,
	"lease_id" text NOT NULL,
	"new_rent_cents" integer NOT NULL,
	"new_start_date" text NOT NULL,
	"new_end_date" text NOT NULL,
	"months" integer NOT NULL,
	"status" text DEFAULT 'sent' NOT NULL,
	"tenant_comment" text,
	"sent_on" text NOT NULL,
	"responded_on" text,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "leases" ADD COLUMN "renewed_from_id" text;--> statement-breakpoint
ALTER TABLE "leases" ADD COLUMN "reminder_90_sent" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "leases" ADD COLUMN "reminder_60_sent" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "leases" ADD COLUMN "move_out_date" text;--> statement-breakpoint
ALTER TABLE "renewal_offers" ADD CONSTRAINT "renewal_offers_lease_id_leases_id_fk" FOREIGN KEY ("lease_id") REFERENCES "public"."leases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "renewal_offers_lease_idx" ON "renewal_offers" USING btree ("lease_id");