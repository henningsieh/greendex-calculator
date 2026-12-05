import { useTranslations } from "@greendex/i18n/client";

import type { AppHref } from "@/app/routes";
import { StarWreath } from "@/components/brand/star-wreath";
import { Link } from "@/lib/i18n/routing";
import { cn } from "@/lib/utils";

interface SiteBrandProps {
  className?: string;
  href?: AppHref;
  wordmarkClassName?: string;
}

/* Header lockup (LOCKED 2026-10-11; spelling corrected in #313): StarWreath (34px) + GreenDex
   (Sans 800, 19px) + Cost Tracker (Mono, 12px, tracking .18em). */
export function SiteBrand({
  className,
  href = "/",
  wordmarkClassName,
}: SiteBrandProps) {
  const t = useTranslations("shell.brand");

  return (
    <Link
      data-testid="site-brand"
      className={cn(
        "inline-flex items-center gap-3 whitespace-nowrap",
        className,
      )}
      href={href}
    >
      <StarWreath data-testid="site-brand-mark" size={34} />
      <span className={cn("flex flex-col leading-none", wordmarkClassName)}>
        <span
          data-testid="site-brand-name"
          className="text-[19px] font-extrabold tracking-tight"
        >
          {t("name")}
        </span>
        {/* Inherits the lockup's color at reduced opacity so the mark stays
            legible on any ground it is placed on (page, Erasmus blue panel).
            Wraps below small screens so the two-word product line yields
            width instead of forcing page scroll at large text; sizes stay
            locked, desktop keeps room for one line. */}
        <span className="font-mono text-xs tracking-[0.18em] whitespace-normal uppercase opacity-70">
          {t("product")}
        </span>
      </span>
    </Link>
  );
}
