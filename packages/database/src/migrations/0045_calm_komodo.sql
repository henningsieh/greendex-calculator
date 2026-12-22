ALTER TABLE "member" ADD COLUMN "assignment_generation" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "host_project_assignment" ADD COLUMN "assignment_generation" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "partner_coordinator_assignment" ADD COLUMN "assignment_generation" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
-- Stamp explicit new assignments under the exact Membership's lock. An upsert
-- can then reactivate only its selected row without rewriting retained grants.
CREATE OR REPLACE FUNCTION bind_coordinator_membership() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'host_project_assignment' THEN
    SELECT organization_id INTO NEW.organization_id FROM "project" WHERE id = NEW.project_id;
  ELSE
    SELECT organization_id INTO NEW.organization_id FROM "project_partner_organization" WHERE id = NEW.partnership_id;
  END IF;
  IF TG_OP = 'INSERT' THEN
    SELECT id, assignment_generation INTO STRICT NEW.membership_id, NEW.assignment_generation
      FROM "member" WHERE organization_id = NEW.organization_id AND user_id = NEW.user_id
      FOR SHARE;
  ELSE
    SELECT id INTO STRICT NEW.membership_id FROM "member"
      WHERE organization_id = NEW.organization_id AND user_id = NEW.user_id;
  END IF;
  RETURN NEW;
END $$;
