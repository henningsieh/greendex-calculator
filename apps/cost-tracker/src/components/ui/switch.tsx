"use client";

import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import { cn } from "cn";

function Switch({ className, ...props }: SwitchPrimitive.Root.Props) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "peer relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border outline-none after:absolute after:-inset-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background aria-invalid:border-destructive data-checked:border-primary data-checked:bg-primary data-unchecked:border-muted-foreground data-unchecked:bg-input data-disabled:cursor-not-allowed data-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none ms-0.5 block size-3.5 rounded-full bg-muted-foreground data-checked:bg-primary-foreground data-checked:ltr:translate-x-3.5 data-checked:rtl:-translate-x-3.5 motion-safe:transition-transform motion-safe:duration-150 motion-safe:ease-[var(--ease-out)]"
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
