---
status: accepted
supersedes:
  - "0020, separate Organization role maps and unassigned Calculator Project Coordinator grants"
  - "0028, application-dependent Organization role authority; not Project lifecycle state or workflow prerequisites"
---

# Share Organization role authority across applications

Calculator and Cost Tracker use one shared backend authorization policy. For the same User, acting Organization, action, and target, both applications derive authority from the same Organization roles and assignments. An application may expose different workflows or enforce its own workflow prerequisites, but it does not change the authority conferred by an Organization role. No application-specific Organization role or role exception is allowed.

[ADR-0004](0004-scope-project-coordination-through-assignments.md) governs Coordination in both applications: assignment to a Hosted Project limits the Project Coordinator to that Project for its Hosting Organization; assignment to a Project Partnership limits the Group Organizer to that Project Partnership for its Partner. The latter grants no authority for the Hosting Organization, another Project Partnership, Organization administration, or Project creation, archival, reopening, or deletion. Other authority the User already has is unchanged.

The current separate role maps and Project lifecycle role matrices are implementation differences to remove, not exceptions to this rule. [#486](https://github.com/henningsieh/greendex-calculator/issues/486) must not ship while its Group Organizer Invitation can grant broader authority in either application. This record does not choose a common role matrix for actions outside that invitation; those differences require explicit decisions before changing the affected workflows.
