import type { ReactNode } from "react";

export function ProtectedPageLayout({
  header,
  children,
}: {
  header: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div data-testid="protected-page-header">{header}</div>
      <div className="min-w-0" data-testid="protected-page-body">
        {children}
      </div>
    </div>
  );
}
