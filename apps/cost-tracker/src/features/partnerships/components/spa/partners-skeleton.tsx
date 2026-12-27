import { cn } from "@/lib/utils";

function Skeleton({ className }: { className: string }) {
  return (
    <div
      className={cn("rounded-lg bg-muted motion-safe:animate-pulse", className)}
    />
  );
}

export const partnersContextClass =
  "flex min-h-0 shrink-0 flex-col border-border bg-card max-md:max-h-[45%] max-md:border-b md:w-56 md:border-e xl:w-72";
export const partnersMainClass =
  "mx-auto w-full max-w-5xl space-y-6 p-4 pe-10 sm:p-8 sm:pe-12";

export function PartnersContextSkeleton({ record }: { record: boolean }) {
  return (
    <div
      data-shell-region="context"
      aria-hidden="true"
      className={cn(partnersContextClass, record && "max-md:hidden", "gap-3 p-4")}
    >
      <Skeleton className="h-5 w-28" />
      <Skeleton className="h-9 w-full" />
      <PartnersRowsSkeleton />
    </div>
  );
}

export function PartnersMainSkeleton({ inbox }: { inbox: boolean }) {
  return (
    <div aria-hidden="true" className={partnersMainClass}>
      <Skeleton className="h-8 w-40" />
      {inbox ? (
        <div className="flex flex-wrap gap-2">
          {["open", "used", "expired", "closed"].map((status) => (
            <Skeleton key={status} className="h-9 w-16" />
          ))}
        </div>
      ) : (
        <Skeleton className="h-14 w-full" />
      )}
      <PartnersRowsSkeleton />
    </div>
  );
}

export function PartnersRowsSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-2">
      <Skeleton className="h-14 w-full" />
      <Skeleton className="h-14 w-full" />
      <Skeleton className="h-14 w-full" />
    </div>
  );
}
