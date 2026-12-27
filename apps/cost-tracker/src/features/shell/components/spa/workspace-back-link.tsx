import { ArrowLeftIcon } from "lucide-react";
import type { ComponentProps } from "react";

import { Link } from "@/lib/i18n/routing";

export function WorkspaceBackLink({
  children,
  ...props
}: ComponentProps<typeof Link>) {
  return (
    <Link
      {...props}
      className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ArrowLeftIcon aria-hidden className="size-4" />
      {children}
    </Link>
  );
}
