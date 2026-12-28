import { ProjectRegister } from "@/features/projects/components/spa/project-register";
import { resolveSpaProjectAccess } from "@/features/projects/spa-access";
import { requireSession } from "@/lib/session";
import { readProjectVisibility } from "@/lib/ui-preferences/server";

export async function ProjectsIndex() {
  const session = await requireSession();
  const [preference, access] = await Promise.all([
    readProjectVisibility(session.user.id),
    resolveSpaProjectAccess(),
  ]);
  return (
    <ProjectRegister
      key={preference.accountKey}
      preference={preference}
      scopes={access}
    />
  );
}
