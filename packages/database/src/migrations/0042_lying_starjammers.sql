-- Take table locks before auditing and backfilling, so concurrent writes cannot
-- create assignments between cleanup and installation of the constraints.
LOCK TABLE "member", "project", "project_partner_organization", "host_project_assignment", "partner_coordinator_assignment" IN SHARE ROW EXCLUSIVE MODE;--> statement-breakpoint
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM "member" m
    WHERE EXISTS (SELECT 1 FROM "host_project_assignment" a JOIN "project" p ON p.id = a.project_id WHERE a.user_id = m.user_id AND p.organization_id = m.organization_id)
       OR EXISTS (SELECT 1 FROM "partner_coordinator_assignment" a JOIN "project_partner_organization" p ON p.id = a.partnership_id WHERE a.user_id = m.user_id AND p.organization_id = m.organization_id)
    GROUP BY m.organization_id, m.user_id HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot bind coordinator assignments: duplicate organization memberships';
  END IF;
END $$;--> statement-breakpoint
DELETE FROM "host_project_assignment" a USING "project" p
WHERE p.id = a.project_id AND NOT EXISTS (SELECT 1 FROM "member" m WHERE m.organization_id = p.organization_id AND m.user_id = a.user_id);--> statement-breakpoint
DELETE FROM "partner_coordinator_assignment" a USING "project_partner_organization" p
WHERE p.id = a.partnership_id AND NOT EXISTS (SELECT 1 FROM "member" m WHERE m.organization_id = p.organization_id AND m.user_id = a.user_id);--> statement-breakpoint
ALTER TABLE "host_project_assignment" ADD COLUMN "organization_id" text DEFAULT NULL;--> statement-breakpoint
ALTER TABLE "host_project_assignment" ADD COLUMN "membership_id" text DEFAULT NULL;--> statement-breakpoint
ALTER TABLE "partner_coordinator_assignment" ADD COLUMN "organization_id" text DEFAULT NULL;--> statement-breakpoint
ALTER TABLE "partner_coordinator_assignment" ADD COLUMN "membership_id" text DEFAULT NULL;--> statement-breakpoint
UPDATE "host_project_assignment" a SET organization_id = p.organization_id, membership_id = m.id
FROM "project" p, "member" m WHERE p.id = a.project_id AND m.organization_id = p.organization_id AND m.user_id = a.user_id;--> statement-breakpoint
UPDATE "partner_coordinator_assignment" a SET organization_id = p.organization_id, membership_id = m.id
FROM "project_partner_organization" p, "member" m WHERE p.id = a.partnership_id AND m.organization_id = p.organization_id AND m.user_id = a.user_id;--> statement-breakpoint
ALTER TABLE "host_project_assignment" ALTER COLUMN "organization_id" SET NOT NULL, ALTER COLUMN "membership_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "partner_coordinator_assignment" ALTER COLUMN "organization_id" SET NOT NULL, ALTER COLUMN "membership_id" SET NOT NULL;--> statement-breakpoint
CREATE FUNCTION bind_coordinator_membership() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'host_project_assignment' THEN
    SELECT organization_id INTO NEW.organization_id FROM "project" WHERE id = NEW.project_id;
  ELSE
    SELECT organization_id INTO NEW.organization_id FROM "project_partner_organization" WHERE id = NEW.partnership_id;
  END IF;
  SELECT id INTO STRICT NEW.membership_id FROM "member"
    WHERE organization_id = NEW.organization_id AND user_id = NEW.user_id;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER bind_host_coordinator_membership BEFORE INSERT OR UPDATE ON "host_project_assignment" FOR EACH ROW EXECUTE FUNCTION bind_coordinator_membership();--> statement-breakpoint
CREATE TRIGGER bind_partner_coordinator_membership BEFORE INSERT OR UPDATE ON "partner_coordinator_assignment" FOR EACH ROW EXECUTE FUNCTION bind_coordinator_membership();--> statement-breakpoint
CREATE UNIQUE INDEX "member_identity_unique" ON "member" USING btree ("id","organization_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "partnership_id_organization_unique" ON "project_partner_organization" USING btree ("id","organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "project_id_organization_unique" ON "project" USING btree ("id","organization_id");--> statement-breakpoint
ALTER TABLE "host_project_assignment" ADD CONSTRAINT "host_assignment_project_scope_fk" FOREIGN KEY ("project_id","organization_id") REFERENCES "public"."project"("id","organization_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "host_project_assignment" ADD CONSTRAINT "host_assignment_membership_fk" FOREIGN KEY ("membership_id","organization_id","user_id") REFERENCES "public"."member"("id","organization_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partner_coordinator_assignment" ADD CONSTRAINT "partner_assignment_partnership_scope_fk" FOREIGN KEY ("partnership_id","organization_id") REFERENCES "public"."project_partner_organization"("id","organization_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partner_coordinator_assignment" ADD CONSTRAINT "partner_assignment_membership_fk" FOREIGN KEY ("membership_id","organization_id","user_id") REFERENCES "public"."member"("id","organization_id","user_id") ON DELETE cascade ON UPDATE no action;
