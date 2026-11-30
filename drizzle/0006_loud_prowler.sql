CREATE TABLE "condition_photos" (
	"id" text PRIMARY KEY NOT NULL,
	"lease_id" text NOT NULL,
	"phase" text NOT NULL,
	"room" text NOT NULL,
	"room_label" text NOT NULL,
	"url" text NOT NULL,
	"source" text NOT NULL,
	"taken_on" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "condition_reports" (
	"id" text PRIMARY KEY NOT NULL,
	"number" integer NOT NULL,
	"lease_id" text NOT NULL,
	"unit_id" text NOT NULL,
	"tenant_id" text NOT NULL,
	"status" text DEFAULT 'collecting' NOT NULL,
	"ai_status" text DEFAULT 'none' NOT NULL,
	"ai_model" text,
	"ai_note" text,
	"deposit_cents" integer NOT NULL,
	"total_cents" integer DEFAULT 0 NOT NULL,
	"settlement" text,
	"charge_id" text,
	"tenant_comment" text,
	"started_on" text NOT NULL,
	"compared_on" text,
	"sent_on" text,
	"responded_on" text,
	"settled_on" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "damage_items" (
	"id" text PRIMARY KEY NOT NULL,
	"report_id" text NOT NULL,
	"room" text NOT NULL,
	"room_label" text NOT NULL,
	"label" text NOT NULL,
	"description" text NOT NULL,
	"kind" text NOT NULL,
	"severity" text NOT NULL,
	"confidence" integer,
	"cost_cents" integer DEFAULT 0 NOT NULL,
	"include" boolean DEFAULT true NOT NULL,
	"source" text DEFAULT 'ai' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "condition_photos" ADD CONSTRAINT "condition_photos_lease_id_leases_id_fk" FOREIGN KEY ("lease_id") REFERENCES "public"."leases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "condition_reports" ADD CONSTRAINT "condition_reports_lease_id_leases_id_fk" FOREIGN KEY ("lease_id") REFERENCES "public"."leases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "condition_reports" ADD CONSTRAINT "condition_reports_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "condition_reports" ADD CONSTRAINT "condition_reports_tenant_id_users_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "damage_items" ADD CONSTRAINT "damage_items_report_id_condition_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."condition_reports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "condition_photos_lease_idx" ON "condition_photos" USING btree ("lease_id","phase");--> statement-breakpoint
CREATE INDEX "condition_reports_lease_idx" ON "condition_reports" USING btree ("lease_id");--> statement-breakpoint
CREATE INDEX "condition_reports_unit_idx" ON "condition_reports" USING btree ("unit_id");--> statement-breakpoint
CREATE INDEX "damage_items_report_idx" ON "damage_items" USING btree ("report_id");