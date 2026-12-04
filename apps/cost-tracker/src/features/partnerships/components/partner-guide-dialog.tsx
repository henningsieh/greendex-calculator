"use client";

import { useTranslations } from "@greendex/i18n/client";
import { InfoIcon, Link2Icon, MailPlusIcon, UserCheckIcon } from "lucide-react";
import {
  createContext,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { PageActionBar } from "@/components/page-action-bar";
import type {
  PageAction,
  PageActionTrigger,
} from "@/components/page-action-bar/types";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const GuideActionContext = createContext<PageAction | null>(null);

export function usePartnerGuideAction() {
  return useContext(GuideActionContext);
}

export function PartnerGuideActionBar() {
  const action = usePartnerGuideAction();
  return action && <PageActionBar actions={[action]} />;
}

export function PartnerGuideDialog({ children }: { children?: ReactNode }) {
  const t = useTranslations("partnerships.partnerOrganizations.guide");
  const [open, setOpen] = useState(false);
  const trigger = useRef<PageActionTrigger>(null);
  const fallback = useRef<HTMLDivElement>(null);
  const action: PageAction = {
    kind: "command",
    id: "partner-guide-trigger",
    label: t("dialogTrigger"),
    icon: <InfoIcon aria-hidden="true" />,
    variant: "ghost",
    align: "end",
    onSelect: (element) => {
      trigger.current = element;
      setOpen(true);
    },
  };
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
    <GuideActionContext.Provider value={action}>
      <div ref={fallback} tabIndex={-1}>
        {children ?? <PartnerGuideActionBar />}
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          finalFocus={() => trigger.current?.() ?? fallback.current}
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
    </GuideActionContext.Provider>
  );
}
