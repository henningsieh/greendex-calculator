import { getTranslations } from "@greendex/i18n/server";
import { notFound } from "next/navigation";

import { GroupOrganizerInvitationAcceptance } from "@/features/partnerships/components/group-organizer-invitation-acceptance";
import { getSession, groupOrganizerInvitationReturnTo } from "@/lib/session";

export const instant = false;

export async function generateMetadata() {
  const t = await getTranslations("participations");
  return {
    title: t("groupOrganizer.invitation.title"),
    robots: { index: false, follow: false },
  };
}

export default async function GroupOrganizerInvitationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const returnTo = groupOrganizerInvitationReturnTo(
    `/group-organizer-invitations/${id}`,
  );
  if (!returnTo) notFound();
  const session = await getSession();
  return (
    <main className="mx-auto w-full max-w-2xl px-5 py-10">
      <GroupOrganizerInvitationAcceptance
        key={`${id}:${session?.user.id ?? "signed-out"}`}
        invitationId={id}
        returnTo={returnTo}
        account={
          session
            ? {
                email: session.user.email,
                emailVerified: session.user.emailVerified,
              }
            : null
        }
      />
    </main>
  );
}
