import { Fragment, type ComponentProps, type ReactNode } from "react";

import { Card, CardContent, CardHeader } from "@/components/ui/card";

interface RegisterCardProps extends Omit<
  ComponentProps<"div">,
  "title" | "children"
> {
  title: ReactNode;
  status?: ReactNode;
  details: readonly {
    id: string;
    label: ReactNode;
    value: ReactNode;
    mono?: boolean;
  }[];
  footer?: ReactNode;
}

export function RegisterCard({
  title,
  status,
  details,
  footer,
  ...attributes
}: RegisterCardProps) {
  return (
    <Card
      {...attributes}
      variant="ember"
      // eslint-disable-next-line shadcn/no-restyle -- Dense register sections own the card spacing.
      className="relative gap-0 px-0 pt-0 pb-3 focus-within:border-primary-border"
    >
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 px-4 pt-3.5">
        <div className="min-w-0 text-sm font-medium wrap-anywhere [&>a]:after:absolute [&>a]:after:inset-0">
          {title}
        </div>
        {status}
      </CardHeader>
      {details.length > 0 && (
        <CardContent className="mt-2 px-4">
          <dl className="grid grid-cols-[minmax(5.5rem,0.7fr)_minmax(0,1.3fr)] items-baseline gap-x-4 gap-y-1 border-t border-border/60 pt-2">
            {details.map(({ id, label, value, mono }) => (
              <Fragment key={id}>
                <dt className="text-xs wrap-anywhere text-muted-foreground">
                  {label}
                </dt>
                <dd className="min-w-0 text-right text-xs wrap-anywhere">
                  {mono ? (
                    <span className="inline-block rounded-sm border border-border/60 bg-muted/50 px-1.5 py-0.5 font-mono text-[11px] tabular-nums">
                      {value}
                    </span>
                  ) : (
                    value
                  )}
                </dd>
              </Fragment>
            ))}
          </dl>
        </CardContent>
      )}
      {footer && (
        <div className="mt-auto">
          <div className="relative mx-4 mt-2 border-t border-border/60 pt-1.5 text-right">
            {footer}
          </div>
        </div>
      )}
    </Card>
  );
}
