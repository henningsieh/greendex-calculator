CREATE TYPE "public"."group_organizer_invitation_status" AS ENUM('pending', 'accepted', 'cancelled', 'expired');--> statement-breakpoint
CREATE TABLE "group_organizer_invitation" (
	"id" text PRIMARY KEY NOT NULL,
	"partnership_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"project_id" text NOT NULL,
	"email" text NOT NULL,
	"issued_by_user_id" text,
	"accepted_by_user_id" text,
	"status" "group_organizer_invitation_status" DEFAULT 'pending' NOT NULL,
	"issued_at" timestamp DEFAULT now() NOT NULL,
	"expires_at" timestamp NOT NULL,
	CONSTRAINT "group_organizer_invitation_normalized_email" CHECK ("group_organizer_invitation"."email" = lower(btrim("group_organizer_invitation"."email")))
);
--> statement-breakpoint
ALTER TABLE "group_organizer_invitation" ADD CONSTRAINT "group_organizer_invitation_partnership_id_project_partner_organization_id_fk" FOREIGN KEY ("partnership_id") REFERENCES "public"."project_partner_organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_organizer_invitation" ADD CONSTRAINT "group_organizer_invitation_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_organizer_invitation" ADD CONSTRAINT "group_organizer_invitation_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_organizer_invitation" ADD CONSTRAINT "group_organizer_invitation_issued_by_user_id_user_id_fk" FOREIGN KEY ("issued_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_organizer_invitation" ADD CONSTRAINT "group_organizer_invitation_accepted_by_user_id_user_id_fk" FOREIGN KEY ("accepted_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "group_organizer_invitation_pending_email_unique" ON "group_organizer_invitation" USING btree ("partnership_id","email") WHERE "group_organizer_invitation"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "group_organizer_invitation_project_idx" ON "group_organizer_invitation" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "group_organizer_invitation_partnership_idx" ON "group_organizer_invitation" USING btree ("partnership_id");