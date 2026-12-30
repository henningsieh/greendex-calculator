"use client";

import { useFormatter, useTranslations } from "@greendex/i18n/client";
import { Button } from "@ui-sdk/react/button";
import {
  FileInput,
  FileInputItem,
  FileInputItemRemove,
  FileInputList,
  FileInputTrigger,
} from "@ui-sdk/react/file-input";
import {
  Progress,
  ProgressIndicator,
  ProgressLabel,
  ProgressTrack,
  ProgressValue,
} from "@ui-sdk/react/progress";
import { LoaderCircleIcon, UploadIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useState, type SubmitEvent } from "react";

import {
  ClaimErrorAlert,
  ClaimSelectField,
  claimPrimaryActionClass,
  claimSecondaryActionClass,
  claimSectionClass,
} from "@/features/claims/components/spa/claim-form-controls";
import { claimTransportLabelKey } from "@/features/claims/components/spa/partner-claim-costs";
import { proofDocumentDownloadHref } from "@/features/claims/components/spa/partner-claim-state";
import type { ClaimCost, ClaimProofDocument } from "@/features/claims/types";
import { useNotifications } from "@/features/shell/components/notifications";
import { orpc } from "@/lib/orpc/orpc";

const acceptedMediaTypes = ["application/pdf", "image/jpeg", "image/png"];
const maximumProofBytes = 10 * 1024 * 1024;

export function PartnerClaimProofs({
  partnershipId,
  entries,
  documents,
  editable,
  refresh,
}: {
  partnershipId: string;
  entries: readonly ClaimCost[];
  documents: readonly ClaimProofDocument[];
  editable: boolean;
  refresh: () => Promise<void>;
}) {
  const t = useTranslations("claims");
  const format = useFormatter();
  const notifications = useNotifications();
  const [files, setFiles] = useState<File[]>([]);
  const [rejected, setRejected] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{
    error: unknown;
    httpStatus?: number;
  } | null>(null);

  function upload(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = files[0];
    if (!file?.size || !editable || busy) return;
    setBusy(true);
    setError(null);
    setRejected(false);
    setProgress(0);
    const data = new FormData();
    data.set("partnershipId", partnershipId);
    data.set("file", file);
    const request = new XMLHttpRequest();
    request.open("POST", "/api/proof-documents");
    request.upload.onprogress = (progressEvent) => {
      if (progressEvent.lengthComputable)
        setProgress(
          Math.round((progressEvent.loaded / progressEvent.total) * 100),
        );
    };
    request.onload = () => {
      void (async () => {
        try {
          let body: unknown;
          try {
            body = JSON.parse(request.responseText);
          } catch {
            body = undefined;
          }
          if (request.status === 201) {
            setProgress(100);
            setFiles([]);
            notifications.show(t("workspace.toast.proofUploaded"));
            await refresh();
          } else {
            setProgress(null);
            setError({ error: body, httpStatus: request.status });
          }
        } catch (cause) {
          setProgress(null);
          setError({ error: cause });
        } finally {
          setBusy(false);
        }
      })();
    };
    request.onerror = () => {
      setBusy(false);
      setProgress(null);
      setError({ error: undefined });
    };
    request.send(data);
  }

  async function link(entryId: string, proofDocumentId: string) {
    if (!editable || busy) return;
    setError(null);
    setBusy(true);
    try {
      await orpc.costs.linkDocument({
        partnershipId,
        entryId,
        proofDocumentId,
      });
      notifications.show(t("workspace.toast.proofLinked"));
      await refresh();
    } catch (cause) {
      setError({ error: cause });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      id="claim-proofs"
      aria-labelledby="claim-proofs-title"
      className={claimSectionClass}
      data-testid="partner-claim-proofs"
    >
      <div className="space-y-1">
        <h2 id="claim-proofs-title" className="text-lg font-semibold">
          {t("workspace.proof.title")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t("workspace.proof.description")}
        </p>
      </div>
      {documents.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t("workspace.proof.empty")}
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border px-3">
          {documents.map((document) => (
            <li
              key={document.id}
              data-testid="partner-claim-document"
              data-document-id={document.id}
              className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
            >
              <Link
                download
                href={proofDocumentDownloadHref(partnershipId, document.id)}
                className="min-w-0 wrap-anywhere text-primary hover:text-primary/80 focus-visible:ring-2 focus-visible:ring-ring"
              >
                {document.originalFileName}
              </Link>
              <span className="font-mono text-xs text-muted-foreground">
                {format.number(document.byteSize)} {t("workspace.proof.bytes")}
              </span>
            </li>
          ))}
        </ul>
      )}
      {editable && (
        <form
          className="grid gap-3 rounded-lg border border-border p-3"
          onSubmit={upload}
          aria-busy={busy}
        >
          <FileInput
            name="file"
            accept={acceptedMediaTypes}
            minSize={1}
            maxSize={maximumProofBytes}
            maxFiles={1}
            value={files}
            disabled={busy}
            onValueChange={(next) => {
              setFiles(next);
              setRejected(false);
              setError(null);
            }}
            onReject={() => setRejected(true)}
          >
            <div className="flex flex-wrap items-center gap-3">
              <FileInputTrigger
                className={claimSecondaryActionClass}
                data-testid="partner-proof-choose"
              >
                <UploadIcon aria-hidden className="size-4" />
                {t("workspace.proof.uploadLabel")}
              </FileInputTrigger>
            </div>
            <FileInputList
              aria-label={t("workspace.proof.title")}
              className="mt-3"
            >
              <FileInputItem>
                {({ file }) => (
                  <div className="flex min-w-0 items-center justify-between gap-2 rounded-lg bg-muted/50 p-2 text-sm">
                    <span className="min-w-0 wrap-anywhere">{file.name}</span>
                    <span className="shrink-0 font-mono text-xs text-muted-foreground">
                      {format.number(file.size)} {t("workspace.proof.bytes")}
                    </span>
                    <FileInputItemRemove
                      aria-label={t("workspace.proof.remove")}
                      className="inline-grid size-8 shrink-0 place-items-center rounded-md hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <XIcon aria-hidden className="size-4" />
                    </FileInputItemRemove>
                  </div>
                )}
              </FileInputItem>
            </FileInputList>
          </FileInput>
          {rejected && (
            <p role="alert" className="text-sm text-destructive">
              {t("workspace.proof.rejected")}
            </p>
          )}
          <Button
            type="submit"
            data-testid="partner-proof-upload"
            disabled={busy || !files.length}
            className={claimPrimaryActionClass}
          >
            {busy && (
              <LoaderCircleIcon
                aria-hidden
                className="size-4 motion-safe:animate-spin"
              />
            )}
            {t("workspace.proof.upload")}
          </Button>
        </form>
      )}
      {progress !== null && (
        <Progress value={progress} data-testid="partner-proof-progress">
          <div className="flex items-center justify-between gap-3">
            <ProgressLabel className="text-xs font-medium">
              {t("workspace.proof.progressLabel")}
            </ProgressLabel>
            <ProgressValue className="font-mono text-xs" />
          </div>
          <ProgressTrack className="mt-1 block h-2 overflow-hidden rounded-full bg-muted">
            <ProgressIndicator className="block h-full rounded-full bg-primary transition-[width]" />
          </ProgressTrack>
        </Progress>
      )}
      <ClaimErrorAlert error={error} />
      {entries.map((entry) => {
        const available = documents.filter(
          (document) => !entry.proofDocumentIds.includes(document.id),
        );
        return (
          <section
            key={entry.id}
            id={`proof-${entry.id}`}
            aria-label={t(claimTransportLabelKey(entry.transportProfile))}
            className="space-y-3 rounded-lg border border-border p-3"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-sm font-medium">
                {t(claimTransportLabelKey(entry.transportProfile))}
              </h3>
              <span className="font-mono text-sm tabular-nums">
                {format.number(Number(entry.amountEur), {
                  style: "currency",
                  currency: "EUR",
                })}
              </span>
            </div>
            <p className="text-sm wrap-anywhere text-muted-foreground">
              {t("workspace.proof.linked")}{" "}
              {entry.proofDocumentIds
                .map(
                  (id) =>
                    documents.find((document) => document.id === id)
                      ?.originalFileName ?? t("workspace.proof.documentFallback"),
                )
                .join(", ") || t("workspace.proof.none")}
            </p>
            {editable && available.length > 0 && (
              <ClaimSelectField
                id={`partner-proof-link-${entry.id}`}
                label={t("workspace.proof.linkLabel")}
                placeholder={t("workspace.proof.selectDocument")}
                value=""
                options={available.map((document) => ({
                  value: document.id,
                  label: document.originalFileName,
                }))}
                disabled={busy}
                onValueChange={(documentId) => void link(entry.id, documentId)}
              />
            )}
          </section>
        );
      })}
    </section>
  );
}
