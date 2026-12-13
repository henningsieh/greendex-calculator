import type { ReactNode } from "react";

export function EmptyState({
  icon,
  title,
  description,
  children,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div className="mx-auto flex max-w-sm flex-col items-center gap-2 px-4 py-10 text-center">
      <span className="mb-2 grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/25 ring-inset [&_svg]:size-7">
        {icon}
      </span>
      <h2 className="text-base font-semibold text-balance">{title}</h2>
      {description && (
        <p className="text-sm/relaxed text-pretty text-muted-foreground">
          {description}
        </p>
      )}
      {children}
    </div>
  );
}
