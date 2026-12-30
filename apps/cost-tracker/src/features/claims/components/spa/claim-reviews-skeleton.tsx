import { cn } from "@/lib/utils";

export const claimMainClass =
  "@container/content mx-auto w-full max-w-5xl space-y-6 p-4 @lg:px-8 @lg:py-6";
export const claimPanelClass = "space-y-4";

export function Bar({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("block rounded-sm bg-muted", className)}
    />
  );
}

export function ClaimPanelSkeleton() {
  return (
    <div
      aria-hidden="true"
      data-testid="claim-panel-skeleton"
      className="space-y-4"
    >
      <Bar className="h-5 w-40" />
      <Bar className="h-9 w-full" />
      <Bar className="h-9 w-full" />
      <Bar className="h-24 w-full" />
    </div>
  );
}
