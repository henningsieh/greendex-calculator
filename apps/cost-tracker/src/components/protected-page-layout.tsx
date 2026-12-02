import { Suspense } from "react";
import type { ComponentProps, ReactElement, ReactNode } from "react";

import { RouteTransition } from "@/components/view-transition-boundaries";
import { ProtectedRouteHeader } from "@/features/breadcrumbs/components/protected-route-header";

type ReadyHeader = ComponentProps<typeof ProtectedRouteHeader>;

export function ProtectedPageLayout({
  header,
  deferredAction,
  bodyFallback,
  frameProps,
  narrow,
  children,
}: {
  header: ReadyHeader;
  deferredAction?: { content: ReactElement; fallback?: ReactElement };
  bodyFallback?: ReactNode;
  frameProps?: FrameProps;
  narrow?: boolean;
  children?: ReactNode;
}) {
  return (
    <RouteTransition>
      <ProtectedPageFrame
        header={
          <ProtectedRouteHeader
            {...header}
            rightButton={
              deferredAction ? (
                <div className="flex flex-col items-stretch gap-2">
                  <Suspense fallback={deferredAction.fallback}>
                    {deferredAction.content}
                  </Suspense>
                  {header.rightButton}
                </div>
              ) : (
                header.rightButton
              )
            }
          />
        }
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
