import { getTranslations } from "@greendex/i18n/server";
import type { QueryClient } from "@tanstack/react-query";

import { ProtectedPageLayout } from "@/components/protected-page-layout";
import { ProjectDataErrorBoundary } from "@/components/query-data-error-boundary";
import { ClaimReview } from "@/features/claims/components/claim-review";
import { ClaimReviewLoading } from "@/features/claims/components/claim-review-loading";
import { orpcQuery } from "@/lib/orpc/orpc";
import { isPresentationRefusal } from "@/lib/orpc/presentation-refusal";
import type { Outputs } from "@/lib/orpc/router";
import { hasOrganizationMembership } from "@/lib/session";
import {
  getQueryClient,
  HydrateClient,
  swallowPrefetchError,
} from "@/lib/tanstack-react-query/hydration";

export async function ReviewContext({
  details,
}: {
  details:
    | Pick<
        Outputs["claims"]["getReviewDetails"],
        "projectName" | "organizationName"
      >
    | undefined;
}) {
  const t = await getTranslations("claims.review");
  if (!details)
    return (
      <span data-claim-review-context="unavailable">
        {t("contextUnavailable")}
      </span>
    );
  return (
    <span data-claim-review-context="resolved">
      {`${details.projectName} · ${details.organizationName}`}
    </span>
  );
}

export default async function ClaimReviewPage({
  params,
}: {
  params: Promise<{ partnershipId: string }>;
}) {
  if (!(await hasOrganizationMembership())) return null;

  const { partnershipId } = await params;
  const client = getQueryClient();
  const options = {
    input: { partnershipId },
    meta: { costTrackerORPC: true },
  } as const;
  const details = client.query(
    orpcQuery.claims.getReviewDetails.queryOptions(options),
  );
  const prefetch = Promise.all(
    [
      client.query(orpcQuery.claims.getDraft.queryOptions(options)),
      client.query(orpcQuery.claims.getHistory.queryOptions(options)),
      details,
      client.query(orpcQuery.claims.reviewerAccess.queryOptions(options)),
      details.then((result) =>
        client.query(
          orpcQuery.projects.get.queryOptions({
            input: { projectId: result.projectId },
            meta: { costTrackerORPC: true },
          }),
        ),
      ),
    ].map((promise) => promise.catch(swallowPrefetchError)),
  );
  const review = await details.catch((error: unknown) => {
    if (!isPresentationRefusal(error))
      console.error("Claim review header context failed.");
    return undefined;
  });

  return (
    <ProtectedPageLayout
      bodyFallback={<ClaimReviewLoading />}
      header={{
        page: "claimReview",
        context: review
          ? { projectId: review.projectId, relationship: "hosted" }
          : undefined,
        description: <ReviewContext details={review} />,
      }}
    >
      <ClaimReviewBody
        client={client}
        partnershipId={partnershipId}
        prefetch={prefetch}
      />
    </ProtectedPageLayout>
  );
}

async function ClaimReviewBody({
  client,
  partnershipId,
  prefetch,
}: {
  client: QueryClient;
  partnershipId: string;
  prefetch: Promise<unknown>;
}) {
  await prefetch;
  return (
    <HydrateClient client={client}>
      <ProjectDataErrorBoundary resource="Claim review">
        <ClaimReview partnershipId={partnershipId} />
      </ProjectDataErrorBoundary>
    </HydrateClient>
  );
}
