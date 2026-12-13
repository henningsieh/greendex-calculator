import { resolveActiveMembershipRole } from "@/features/organizations/access";
import { isStaffOrganizationRole } from "@/features/organizations/staff-eligibility";
import { ProjectRegister } from "@/features/projects/components/spa/project-register";
import { requireSession } from "@/lib/session";
import { readProjectVisibility } from "@/lib/ui-preferences/server";

export async function ProjectsIndex() {
  const [session, role] = await Promise.all([
    requireSession(),
    resolveActiveMembershipRole(),
  ]);
  const preference = await readProjectVisibility(session.user.id);
  return (
    <ProjectRegister
      key={preference.accountKey}
      preference={preference}
      staff={isStaffOrganizationRole(role)}
    />
  );
}
