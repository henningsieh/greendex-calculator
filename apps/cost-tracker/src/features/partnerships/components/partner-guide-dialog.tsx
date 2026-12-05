"use client";

import { useTranslations } from "@greendex/i18n/client";
import { InfoIcon, Link2Icon, MailPlusIcon, UserCheckIcon } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function PartnerGuideDialog({ children }: { children?: ReactNode }) {
  const t = useTranslations("partnerships.partnerOrganizations.guide");
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const steps = [
    { icon: MailPlusIcon, title: t("inviteTitle"), text: t("inviteText") },
    { icon: UserCheckIcon, title: t("joinTitle"), text: t("joinText") },
    {
      icon: Link2Icon,
      title: t("collaborateTitle"),
      text: t("collaborateText"),
    },
  ];

  return (
    <>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {children && (
          <div className="hidden min-w-0 basis-full has-[>:not(template,script,[hidden])]:block sm:flex-1 sm:basis-0">
            {children}
          </div>
        )}
        <Button
          ref={trigger}
          // oxlint-disable-next-line shadcn/no-restyle -- Page actions must wrap long labels at high zoom.
          className="ml-auto h-auto min-h-10 max-w-full text-start whitespace-normal"
          data-testid="partner-guide-trigger"
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
          type="button"
          variant="ghost"
        >
          <InfoIcon aria-hidden="true" />
          <span className="min-w-0 wrap-anywhere">{t("dialogTrigger")}</span>
        </Button>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          finalFocus={trigger}
          className="sm:max-w-lg"
          data-testid="partner-guide-dialog"
        >
          <DialogHeader>
            <DialogTitle>{t("title")}</DialogTitle>
          </DialogHeader>
          <ol className="grid gap-6">
            {steps.map((step, index) => (
              <li className="flex gap-4" key={step.title}>
                <span
                  aria-hidden="true"
                  className="font-heading text-3xl font-extrabold text-primary"
                >
                  {index + 1}
                </span>
                <div className="min-w-0 space-y-1">
                  <p className="flex items-center gap-2 font-semibold">
                    <step.icon
                      aria-hidden="true"
                      className="size-4 shrink-0 text-muted-foreground"
                    />
                    {step.title}
                  </p>
                  <p className="text-sm/relaxed text-muted-foreground">
                    {step.text}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </DialogContent>
      </Dialog>
    </>
  );
}
