"use client";

import {
  Fragment,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

function ParticipantValue({ value }: { value: ReactNode }) {
  return typeof value === "string" ? <ParticipantText value={value} /> : value;
}

function ParticipantText({ value }: { value: string }) {
  const textRef = useRef<HTMLElement>(null);
  const fullValueId = useId();
  const [clipped, setClipped] = useState(false);

  useEffect(() => {
    const text = textRef.current;
    if (!text) return;
    let active = true;
    const measure = () => {
      if (active) setClipped(text.scrollWidth > text.clientWidth);
    };
    const observer =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(measure);
    observer?.observe(text);
    void document.fonts?.ready.then(measure);
    measure();
    return () => {
      active = false;
      observer?.disconnect();
    };
  }, [value]);

  return (
    <span className="relative block max-w-full min-w-0 has-[>bdi:dir(rtl)]:[direction:rtl]">
      <bdi
        ref={textRef}
        className="block truncate"
        aria-hidden={clipped || undefined}
      >
        {value}
      </bdi>
      {clipped && (
        <Popover>
          <PopoverTrigger
            render={
              <button
                type="button"
                className="absolute inset-y-0 inset-e-0 w-6 max-w-full cursor-pointer rounded-sm bg-card text-end underline decoration-dotted underline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span aria-hidden="true">…</span>
                <span className="sr-only select-none">{value}</span>
              </button>
            }
          />
          <PopoverContent
            aria-labelledby={fullValueId}
            className="max-w-[calc(100vw-2rem)]"
          >
            <bdi id={fullValueId} className="wrap-anywhere">
              {value}
            </bdi>
          </PopoverContent>
        </Popover>
      )}
    </span>
  );
}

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
      <CardHeader className="grid-cols-[minmax(0,1fr)_fit-content(85%)] items-start gap-2 px-4">
        <CardTitle id={titleId} as="h3" className="min-h-lh min-w-0">
          <ParticipantValue value={name} />
        </CardTitle>
        <div className="grid min-w-0 justify-items-end whitespace-nowrap *:max-w-full">
          {status}
        </div>
      </CardHeader>
      <CardContent className="mt-2 px-4">
        <dl className="grid grid-cols-[fit-content(35%)_minmax(0,1fr)] items-start gap-x-4 gap-y-1 border-t border-border/60 pt-2 text-xs">
          {fields.map(({ label, value }, index) => (
            <Fragment key={index}>
              <dt className="min-h-lh min-w-0 truncate text-muted-foreground">
                {label}
              </dt>
              <dd
                className="grid min-h-lh min-w-0 justify-items-end text-end whitespace-nowrap *:max-w-full"
                data-field-value={typeof value === "string" ? value : undefined}
              >
                <ParticipantValue value={value} />
              </dd>
            </Fragment>
          ))}
        </dl>
      </CardContent>
      {actions && (
        <div className="mt-auto">
          <div className="mx-4 mt-2 grid auto-cols-[minmax(0,max-content)] grid-flow-col auto-rows-[minmax(--spacing(10),auto)] items-center justify-end justify-items-end gap-2 border-t border-border/60 pt-2 *:max-w-full *:whitespace-normal">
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
  label?: string;
}) {
  return (
    <ul
      aria-label={label}
      aria-hidden={label === undefined || undefined}
      className="grid grid-cols-1 gap-4 @2xl/content:grid-cols-2 @4xl/content:grid-cols-3"
    >
      {children}
    </ul>
  );
}
