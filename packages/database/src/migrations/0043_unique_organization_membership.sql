-- 0042 has already shipped; check even Memberships without assignments here.
-- Lock writers until the unique index enforces the same rule for future writes.
LOCK TABLE "member" IN SHARE ROW EXCLUSIVE MODE;--> statement-breakpoint
DO $$
DECLARE
  duplicates text;
BEGIN
  SELECT string_agg(format('(%s, %s)', organization_id, user_id), ', ')
  INTO duplicates
  FROM (
    SELECT organization_id, user_id
    FROM "member"
    GROUP BY organization_id, user_id
    HAVING count(*) > 1
    ORDER BY organization_id, user_id
  ) duplicate_memberships;
  IF duplicates IS NOT NULL THEN
    RAISE EXCEPTION 'Duplicate Memberships must be resolved before enforcing one Membership per Organization and User'
      USING ERRCODE = '23505', DETAIL = duplicates;
  END IF;
END $$;--> statement-breakpoint
CREATE UNIQUE INDEX "member_organization_user_unique" ON "member" USING btree ("organization_id","user_id");
