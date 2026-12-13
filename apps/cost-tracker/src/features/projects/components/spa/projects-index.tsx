import { ProjectRegister } from "@/features/projects/components/spa/project-register";
import { requireSession } from "@/lib/session";
import { readProjectVisibility } from "@/lib/ui-preferences/server";

export async function ProjectsIndex() {
  const session = await requireSession();
  const preference = await readProjectVisibility(session.user.id);
  return <ProjectRegister key={preference.accountKey} preference={preference} />;
}
