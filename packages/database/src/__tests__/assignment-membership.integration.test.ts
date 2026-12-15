// @vitest-environment node
import { randomUUID } from "node:crypto";

import { Pool } from "pg";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 4 });
let host: string;
let partner: string;
let stranger: string;
let person: string;
let project: string;
let partnership: string;
let hostMember: string;
let partnerMember: string;

beforeEach(async () => {
  host = randomUUID();
  partner = randomUUID();
  stranger = randomUUID();
  person = randomUUID();
  project = randomUUID();
  partnership = randomUUID();
  hostMember = randomUUID();
  partnerMember = randomUUID();
  for (const id of [host, partner, stranger])
    await pool.query(
      "INSERT INTO organization (id, name, slug, country, created_at) VALUES ($1, $1, $1, $2, now())",
      [id, "DE"],
    );
  await pool.query('INSERT INTO "user" (id, name, email) VALUES ($1, $1, $2)', [
    person,
    `${person}@example.org`,
  ]);
  await pool.query(
    "INSERT INTO project (id, organization_id, name, start_date, end_date, location, country) VALUES ($1, $2, $1, now(), now(), $3, $4)",
    [project, host, "Berlin", "DE"],
  );
  await pool.query(
    "INSERT INTO project_partner_organization (id, project_id, organization_id) VALUES ($1, $2, $3)",
    [partnership, project, partner],
  );
  await pool.query(
    "INSERT INTO member (id, organization_id, user_id, role, created_at) VALUES ($1, $2, $3, $4, now()), ($5, $6, $3, $4, now())",
    [hostMember, host, person, "project-coordinator", partnerMember, partner],
  );
});

afterEach(async () => {
  await pool.query("DELETE FROM organization WHERE id = ANY($1::text[])", [
    [host, partner, stranger],
  ]);
  await pool.query('DELETE FROM "user" WHERE id = $1', [person]);
});

afterAll(() => pool.end());

describe("assignment Membership lifetime", () => {
  it("rejects a second Membership in the same Organization even before an assignment exists", async () => {
    await expect(
      pool.query(
        "INSERT INTO member (id, organization_id, user_id, role, created_at) VALUES ($1, $2, $3, $4, now())",
        [randomUUID(), host, person, "participant"],
      ),
    ).rejects.toMatchObject({
      code: "23505",
      constraint: "member_organization_user_unique",
    });
  });

  it("binds exact scope, rejects identity transfers and does not revive grants", async () => {
    await pool.query(
      "INSERT INTO host_project_assignment (project_id, user_id) VALUES ($1, $2)",
      [project, person],
    );
    await pool.query(
      "INSERT INTO partner_coordinator_assignment (partnership_id, user_id) VALUES ($1, $2)",
      [partnership, person],
    );
    await expect(
      pool.query("UPDATE project SET organization_id = $1 WHERE id = $2", [
        stranger,
        project,
      ]),
    ).rejects.toMatchObject({ code: "23503" });
    await expect(
      pool.query("UPDATE member SET organization_id = $1 WHERE id = $2", [
        stranger,
        hostMember,
      ]),
    ).rejects.toMatchObject({ code: "23503" });
    await pool.query("UPDATE member SET role = $1 WHERE id = $2", [
      "participant",
      hostMember,
    ]);
    expect(
      (
        await pool.query(
          "SELECT 1 FROM host_project_assignment WHERE project_id = $1",
          [project],
        )
      ).rowCount,
    ).toBe(1);
    await pool.query("DELETE FROM member WHERE id = $1", [hostMember]);
    expect(
      (
        await pool.query(
          "SELECT * FROM host_project_assignment WHERE project_id = $1",
          [project],
        )
      ).rowCount,
    ).toBe(0);
    expect(
      (
        await pool.query(
          "SELECT * FROM partner_coordinator_assignment WHERE partnership_id = $1",
          [partnership],
        )
      ).rowCount,
    ).toBe(1);
    await expect(
      pool.query(
        "INSERT INTO host_project_assignment (project_id, user_id) VALUES ($1, $2)",
        [project, person],
      ),
    ).rejects.toThrow();
    await pool.query(
      "INSERT INTO member (id, organization_id, user_id, role, created_at) VALUES ($1, $2, $3, $4, now())",
      [randomUUID(), host, person, "project-coordinator"],
    );
    expect(
      (
        await pool.query(
          "SELECT * FROM host_project_assignment WHERE project_id = $1",
          [project],
        )
      ).rowCount,
    ).toBe(0);
    await pool.query("DELETE FROM member WHERE id = $1", [partnerMember]);
    expect(
      (
        await pool.query(
          "SELECT * FROM partner_coordinator_assignment WHERE partnership_id = $1",
          [partnership],
        )
      ).rowCount,
    ).toBe(0);
    await expect(
      pool.query(
        "INSERT INTO partner_coordinator_assignment (partnership_id, user_id) VALUES ($1, $2)",
        [partnership, person],
      ),
    ).rejects.toThrow();
  });

  it.each(["READ COMMITTED", "REPEATABLE READ", "SERIALIZABLE"])(
    "does not commit an assignment racing Membership deletion at %s",
    async (isolation) => {
      const deleter = await pool.connect();
      const writer = await pool.connect();
      try {
        await deleter.query("BEGIN");
        await writer.query(`BEGIN ISOLATION LEVEL ${isolation}`);
        await writer.query("SELECT id FROM member WHERE id = $1", [hostMember]);
        const deletion = await deleter.query("DELETE FROM member WHERE id = $1", [
          hostMember,
        ]);
        expect(deletion.rowCount).toBe(1);
        const assignment = writer.query(
          "INSERT INTO host_project_assignment (project_id, user_id) VALUES ($1, $2)",
          [project, person],
        );
        const assignmentRejection = expect(assignment).rejects.toThrow();
        await new Promise((resolve) => setTimeout(resolve, 100));
        await deleter.query("COMMIT");
        await assignmentRejection;
        await writer.query("ROLLBACK");
        expect(
          (
            await pool.query(
              "SELECT * FROM host_project_assignment WHERE project_id = $1",
              [project],
            )
          ).rowCount,
        ).toBe(0);
      } finally {
        await deleter.query("ROLLBACK");
        await writer.query("ROLLBACK");
        deleter.release();
        writer.release();
      }
    },
  );

  it.each(["host", "partner"])(
    "cascades a concurrently committed %s assignment when deletion follows insertion",
    async (side) => {
      const membership = side === "host" ? hostMember : partnerMember;
      const writer = await pool.connect();
      const deleter = await pool.connect();
      const table =
        side === "host"
          ? "host_project_assignment"
          : "partner_coordinator_assignment";
      const column = side === "host" ? "project_id" : "partnership_id";
      const scope = side === "host" ? project : partnership;
      try {
        await writer.query("BEGIN");
        await deleter.query("BEGIN");
        await writer.query(
          `INSERT INTO ${table} (${column}, user_id) VALUES ($1, $2)`,
          [scope, person],
        );
        const deletion = deleter.query("DELETE FROM member WHERE id = $1", [
          membership,
        ]);
        await new Promise((resolve) => setTimeout(resolve, 100));
        await writer.query("COMMIT");
        expect((await deletion).rowCount).toBe(1);
        await deleter.query("COMMIT");
        expect(
          (
            await pool.query(`SELECT * FROM ${table} WHERE ${column} = $1`, [
              scope,
            ])
          ).rowCount,
        ).toBe(0);
      } finally {
        await writer.query("ROLLBACK");
        await deleter.query("ROLLBACK");
        writer.release();
        deleter.release();
      }
    },
  );

  it("keeps named scope constraints short and cascades scope deletion", async () => {
    const names = [
      "host_assignment_project_scope_fk",
      "host_assignment_membership_fk",
      "partner_assignment_partnership_scope_fk",
      "partner_assignment_membership_fk",
    ];
    const constraints = await pool.query<{ conname: string }>(
      "SELECT conname FROM pg_constraint WHERE conname = ANY($1::text[])",
      [names],
    );
    expect(constraints.rows.map(({ conname }) => conname).sort()).toEqual(
      [...names].sort(),
    );
    expect(names.every((name) => Buffer.byteLength(name) <= 63)).toBe(true);
    const userId = randomUUID(),
      membershipHost = randomUUID(),
      membershipPartner = randomUUID();
    const newProject = randomUUID(),
      newPartnership = randomUUID();
    try {
      await pool.query(
        'INSERT INTO "user" (id, name, email) VALUES ($1, $1, $2)',
        [userId, `${userId}@example.org`],
      );
      await pool.query(
        "INSERT INTO member (id, organization_id, user_id, role, created_at) VALUES ($1, $2, $3, $4, now()), ($5, $6, $3, $4, now())",
        [
          membershipHost,
          host,
          userId,
          "project-coordinator",
          membershipPartner,
          partner,
        ],
      );
      await pool.query(
        "INSERT INTO project (id, organization_id, name, start_date, end_date, location, country) VALUES ($1, $2, $1, now(), now(), $3, $4)",
        [newProject, host, "Berlin", "DE"],
      );
      await pool.query(
        "INSERT INTO project_partner_organization (id, project_id, organization_id) VALUES ($1, $2, $3)",
        [newPartnership, newProject, partner],
      );
      await pool.query(
        "INSERT INTO host_project_assignment (project_id, user_id) VALUES ($1, $2)",
        [newProject, userId],
      );
      await pool.query(
        "INSERT INTO partner_coordinator_assignment (partnership_id, user_id) VALUES ($1, $2)",
        [newPartnership, userId],
      );
      await pool.query("DELETE FROM project_partner_organization WHERE id = $1", [
        newPartnership,
      ]);
      expect(
        (
          await pool.query(
            "SELECT 1 FROM partner_coordinator_assignment WHERE partnership_id = $1",
            [newPartnership],
          )
        ).rowCount,
      ).toBe(0);
      expect(
        (
          await pool.query(
            "SELECT 1 FROM host_project_assignment WHERE project_id = $1",
            [newProject],
          )
        ).rowCount,
      ).toBe(1);
      await pool.query(
        "INSERT INTO project_partner_organization (id, project_id, organization_id) VALUES ($1, $2, $3)",
        [newPartnership, newProject, partner],
      );
      await pool.query(
        "INSERT INTO partner_coordinator_assignment (partnership_id, user_id) VALUES ($1, $2)",
        [newPartnership, userId],
      );
      await pool.query("DELETE FROM project WHERE id = $1", [newProject]);
      expect(
        (
          await pool.query(
            "SELECT 1 FROM host_project_assignment WHERE project_id = $1",
            [newProject],
          )
        ).rowCount,
      ).toBe(0);
      expect(
        (
          await pool.query(
            "SELECT 1 FROM partner_coordinator_assignment WHERE partnership_id = $1",
            [newPartnership],
          )
        ).rowCount,
      ).toBe(0);
      expect(
        (
          await pool.query("SELECT 1 FROM member WHERE id = ANY($1::text[])", [
            [membershipHost, membershipPartner],
          ])
        ).rowCount,
      ).toBe(2);
    } finally {
      await pool.query("DELETE FROM project WHERE id = $1", [newProject]);
      await pool.query('DELETE FROM "user" WHERE id = $1', [userId]);
    }
  });
});
