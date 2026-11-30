CREATE TABLE "damage_findings" (
	"id" text PRIMARY KEY NOT NULL,
	"inspection_id" text NOT NULL,
	"item" integer,
	"room" text NOT NULL,
	"label" text NOT NULL,
	"description" text NOT NULL,
	"severity" text NOT NULL,
	"confidence" integer,
	"ai_suggests_wear" boolean DEFAULT false NOT NULL,
	"source" text NOT NULL,
	"decision" text DEFAULT 'pending' NOT NULL,
	"cost_cents" integer,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "deposit_settlements" (
	"id" text PRIMARY KEY NOT NULL,
	"lease_id" text NOT NULL,
	"inspection_id" text NOT NULL,
	"deposit_cents" integer NOT NULL,
	"deductions_cents" integer NOT NULL,
	"refund_cents" integer NOT NULL,
	"amount_due_cents" integer NOT NULL,
	"move_out_date" text NOT NULL,
	"return_deadline" text NOT NULL,
	"status" text DEFAULT 'sent' NOT NULL,
	"sent_on" text NOT NULL,
	"refunded_on" text,
	"charge_id" text,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "inspection_photos" (
	"id" text PRIMARY KEY NOT NULL,
	"inspection_id" text NOT NULL,
	"item" integer NOT NULL,
	"room" text NOT NULL,
	"url" text NOT NULL,
	"taken_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "inspections" (
	"id" text PRIMARY KEY NOT NULL,
	"lease_id" text NOT NULL,
	"unit_id" text NOT NULL,
	"tenant_id" text NOT NULL,
	"kind" text NOT NULL,
	"status" text DEFAULT 'requested' NOT NULL,
	"requested_on" text NOT NULL,
	"submitted_on" text,
	"confirmed_on" text,
	"ai_status" text DEFAULT 'none' NOT NULL,
	"ai_note" text,
	"ai_model" text,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "damage_findings" ADD CONSTRAINT "damage_findings_inspection_id_inspections_id_fk" FOREIGN KEY ("inspection_id") REFERENCES "public"."inspections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deposit_settlements" ADD CONSTRAINT "deposit_settlements_lease_id_leases_id_fk" FOREIGN KEY ("lease_id") REFERENCES "public"."leases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deposit_settlements" ADD CONSTRAINT "deposit_settlements_inspection_id_inspections_id_fk" FOREIGN KEY ("inspection_id") REFERENCES "public"."inspections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inspection_photos" ADD CONSTRAINT "inspection_photos_inspection_id_inspections_id_fk" FOREIGN KEY ("inspection_id") REFERENCES "public"."inspections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_lease_id_leases_id_fk" FOREIGN KEY ("lease_id") REFERENCES "public"."leases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_tenant_id_users_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "damage_findings_idx" ON "damage_findings" USING btree ("inspection_id");--> statement-breakpoint
CREATE INDEX "inspection_photos_idx" ON "inspection_photos" USING btree ("inspection_id");--> statement-breakpoint
CREATE INDEX "inspections_lease_idx" ON "inspections" USING btree ("lease_id");