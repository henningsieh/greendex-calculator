import type { ReactElement, Ref } from "react";

interface ProtectedPageHeaderProps {
  eyebrow: string;
  title: string;
  titleRef?: Ref<HTMLHeadingElement>;
  /** A string or a streamed node (the shell renders it inside one paragraph). */
  description?: React.ReactNode;
  status?: ReactElement;
  actionBar?: ReactElement;
}

export default function ProtectedPageHeader({
  eyebrow,
  title,
  titleRef,
  description,
  status,
  actionBar,
}: ProtectedPageHeaderProps) {
  return (
    <header className="flex min-w-0 flex-col gap-4">
      <div className="max-w-3xl min-w-0">
        <p className="type-ember-eyebrow">{eyebrow}</p>
        <div className="mt-2 flex min-w-0 flex-wrap items-center gap-3">
          <h1
            ref={titleRef}
            tabIndex={titleRef ? -1 : undefined}
            className="min-w-0 text-4xl wrap-anywhere"
          >
            {title}
          </h1>
          {status}
        </div>
        {description ? (
          <p className="mt-4 text-sm/8 text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {actionBar}
    </header>
  );
}
