import { Suspense } from "react";
import type { ComponentProps, ReactElement, ReactNode } from "react";

import { RouteTransition } from "@/components/view-transition-boundaries";
import { ProtectedRouteHeader } from "@/features/breadcrumbs/components/protected-route-header";

type ReadyHeader = ComponentProps<typeof ProtectedRouteHeader>;

export function ProtectedPageLayout({
  header,
  bodyFallback,
  frameProps,
  narrow,
  children,
}: {
  header: ReadyHeader;
  bodyFallback?: ReactNode;
  frameProps?: FrameProps;
  narrow?: boolean;
  children?: ReactNode;
}) {
  return (
    <RouteTransition>
      <ProtectedPageFrame
        header={<ProtectedRouteHeader {...header} />}
        frameProps={frameProps}
        narrow={narrow}
      >
        {bodyFallback === undefined ? (
          children
        ) : (
          <Suspense fallback={bodyFallback}>{children}</Suspense>
        )}
      </ProtectedPageFrame>
    </RouteTransition>
  );
}

export function DeferredPageActions({
  children,
  fallback,
}: {
  children: ReactElement;
  fallback: ReactElement;
}) {
  return <Suspense fallback={fallback}>{children}</Suspense>;
}

type FrameProps = Pick<ComponentProps<"div">, "ref" | "tabIndex"> & {
  "data-testid"?: string;
  "data-hydrated"?: string;
  "data-archived"?: boolean;
  "data-project-id"?: string;
  "data-relationship"?: string;
};

export function ProtectedPageFrame({
  header,
  children,
  frameProps,
  narrow,
}: {
  header: ReactNode;
  frameProps?: FrameProps;
  narrow?: boolean;
  children?: ReactNode;
}) {
  return (
    <div
      {...frameProps}
      className={
        narrow
          ? "flex max-w-5xl min-w-0 flex-col gap-6"
          : "flex min-w-0 flex-col gap-6"
      }
    >
      <div data-testid="protected-page-header">{header}</div>
      {children != null && (
        <div className="min-w-0" data-testid="protected-page-body">
          {children}
        </div>
      )}
    </div>
  );
}
