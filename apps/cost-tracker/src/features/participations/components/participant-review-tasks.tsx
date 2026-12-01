"use client";

import { useTranslations } from "@greendex/i18n/client";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { ErrorPresentation } from "@/components/error-presentation/error-presentation";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { getORPCErrorPresentation } from "@/lib/orpc/error-message";
import { getErrorStatus } from "@/lib/orpc/error-status";
import { orpc, orpcQuery } from "@/lib/orpc/orpc";
import type { Outputs } from "@/lib/orpc/router";

type ReviewTask = Outputs["duplicateReviews"]["list"][number];
type ReviewDecision = NonNullable<ReviewTask["decision"]>;
const reviewDecisions: ReviewDecision[] = [
  "same_person",
  "distinct_persons",
  "dismiss",
];

function ReviewTaskControls({
  task,
  canMutate,
  refresh,
  onFeedback,
}: {
  task: ReviewTask;
  canMutate: boolean;
  refresh: () => Promise<void>;
  onFeedback: (message: React.ReactNode) => void;
}) {
  const t = useTranslations("participations");
  const [decision, setDecision] = useState<ReviewDecision>("same_person");
  const onError = (error: unknown) =>
    onFeedback(<ErrorPresentation error={error} />);
  const assign = useMutation({
    mutationFn: () =>
      orpc.duplicateReviews.assign({
        partnershipId: task.partnershipId,
        id: task.id,
      }),
    onSuccess: async () => {
      onFeedback(t("review.assignedFeedback"));
      await refresh();
    },
    onError,
  });
  const resolve = useMutation({
    mutationFn: () =>
      orpc.duplicateReviews.resolve({
        partnershipId: task.partnershipId,
        id: task.id,
        decision,
        survivorParticipationId: task.existingParticipationId,
      }),
    onSuccess: async () => {
      onFeedback(t("review.resolvedFeedback"));
      await refresh();
    },
    onError,
  });
  return (
    <li
      className="space-y-3 py-4"
      data-task-status={task.status}
      data-task-decision={task.decision ?? "none"}
    >
      <p>
        {t("review.registeredUser")} {task.candidateEmail}
      </p>
      <Badge variant="secondary">
        {t("review.task")} {t(`review.status.${task.status}`)}
      </Badge>
      <p className="text-sm">
        {t("review.existingParticipation")} {task.existingParticipationId}
      </p>
      {task.assignedToUserId && (
        <p className="text-sm">
          {t("review.assignedUser")} {task.assignedToUserId}
        </p>
      )}
      {canMutate && task.status === "open" && (
        <Button
          type="button"
          variant="outline"
          disabled={assign.isPending}
          data-testid="review-task-assign"
          onClick={() => assign.mutate()}
        >
          {t("review.assignToMe")}
        </Button>
      )}
      {canMutate && task.status === "assigned" && (
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-2">
            <Label htmlFor={`review-decision-${task.id}`}>
              {t("review.decision")}
            </Label>
            <select
              className="h-9 rounded-md border bg-background px-3 text-sm"
              id={`review-decision-${task.id}`}
              data-testid={`review-decision-${task.id}`}
              value={decision}
              onChange={(event) => {
                const selected = reviewDecisions.find(
                  (entry) => entry === event.target.value,
                );
                if (selected) setDecision(selected);
              }}
            >
              {reviewDecisions.map((entry) => (
                <option key={entry} value={entry}>
                  {t(`review.decisions.${entry}`)}
                </option>
              ))}
            </select>
          </div>
          <Button
            type="button"
            disabled={resolve.isPending}
            data-testid="review-task-resolve"
            onClick={() => resolve.mutate()}
          >
            {t("review.resolve")}
          </Button>
        </div>
      )}
      {task.decision && (
        <p>
          {t("review.decisionLabel")} {t(`review.decisions.${task.decision}`)}
        </p>
      )}
    </li>
  );
}

export function ReviewTasks({
  partnershipId,
  canMutate,
  archived,
}: {
  partnershipId: string;
  canMutate: boolean;
  archived: boolean;
}) {
  const t = useTranslations("participations");
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState<React.ReactNode>("");
  const options = orpcQuery.duplicateReviews.list.queryOptions({
    input: { partnershipId },
    meta: { costTrackerORPC: true },
    retry: false,
    retryOnMount: false,
    staleTime: 30_000,
  });
  const tasks = useQuery(options);
  const refusal =
    tasks.error instanceof ORPCError &&
    (getORPCErrorPresentation(tasks.error).key ===
      "PARTNER_DUPLICATE_REVIEW_REQUIRED" ||
      [401, 403].includes(getErrorStatus(tasks.error.code)));
  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: options.queryKey });
  };
  return (
    <section
      aria-label={t("review.tasksLabel")}
      data-testid="review-tasks"
      className="space-y-4"
    >
      {tasks.isPending ? (
        <output>{t("review.loading")}</output>
      ) : tasks.isError ? (
        <Alert
          className="after:hidden"
          data-error-key={getORPCErrorPresentation(tasks.error).key}
        >
          <AlertTitle>{t("review.loadError")}</AlertTitle>
          <AlertDescription>
            <ErrorPresentation error={tasks.error} />
          </AlertDescription>
          {!refusal && (
            <div className="flex pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="review-tasks-retry"
                onClick={() => void tasks.refetch()}
              >
                {t("review.retry")}
              </Button>
            </div>
          )}
        </Alert>
      ) : tasks.data.length === 0 ? (
        <p>{t("review.empty")}</p>
      ) : (
        <fieldset disabled={archived}>
          <ul className="divide-y">
            {tasks.data.map((task) => (
              <ReviewTaskControls
                key={task.id}
                task={task}
                canMutate={canMutate}
                refresh={refresh}
                onFeedback={setFeedback}
              />
            ))}
          </ul>
        </fieldset>
      )}
      {feedback && (
        <Alert>
          <AlertTitle>{t("review.update")}</AlertTitle>
          <AlertDescription>{feedback}</AlertDescription>
        </Alert>
      )}
    </section>
  );
}
