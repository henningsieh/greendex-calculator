import { Fragment, type ReactNode } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function ParticipantCard({
  name,
  status,
  fields,
  actions,
  titleId,
}: {
  name: ReactNode;
  titleId?: string;
  status: ReactNode;
  fields: { label: ReactNode; value: ReactNode }[];
  actions?: [ReactNode] | [ReactNode, ReactNode];
}) {
  return (
    <Card
      size="sm"
      variant="ember"
      disabled={!actions}
      // eslint-disable-next-line shadcn/no-restyle -- Match the compact register card rhythm and focus treatment.
      className="h-full gap-0 pb-3 focus-within:border-primary-border"
    >
      <CardHeader className="flex flex-wrap items-start justify-between gap-2 px-4">
        <CardTitle id={titleId} as="h3" className="min-w-0 flex-1">
          <span
            className="block truncate"
            title={typeof name === "string" ? name : undefined}
          >
            {name}
          </span>
        </CardTitle>
        {status}
      </CardHeader>
      <CardContent className="mt-2 px-4">
        <dl className="grid grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)] items-baseline gap-x-4 gap-y-1 border-t border-border/60 pt-2 text-xs">
          {fields.map(({ label, value }, index) => (
            <Fragment key={index}>
              <dt className="min-w-0 wrap-anywhere text-muted-foreground">
                {label}
              </dt>
              <dd
                className="min-w-0 text-right wrap-anywhere"
                data-field-value={typeof value === "string" ? value : undefined}
              >
                {value}
              </dd>
            </Fragment>
          ))}
        </dl>
      </CardContent>
      {actions && (
        <div className="mt-auto">
          <div className="mx-4 mt-2 flex flex-wrap justify-end gap-2 border-t border-border/60 pt-2 *:max-w-full *:whitespace-normal">
            {actions}
          </div>
        </div>
      )}
    </Card>
  );
}

export function ParticipantGrid({
  children,
  label,
}: {
  children: ReactNode;
  label: string;
}) {
  return (
    <ul
      aria-label={label}
      className="grid grid-cols-1 gap-4 @2xl/content:grid-cols-2 @4xl/content:grid-cols-3"
    >
      {children}
    </ul>
  );
}
