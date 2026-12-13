"use client";
import { ArrowUpIcon, ArrowUpDownIcon } from "lucide-react";
import { useState } from "react";

import { Count } from "@/ui-sdk/data-value";
import { useActivationPop } from "@/ui-sdk/interaction-motion";

import motion from "@/ui-sdk/motion.module.css";

export function DirectionArrow({ descending }: { descending: boolean }) {
  return (
    <ArrowUpIcon
      aria-hidden
      className={motion.direction}
      data-descending={descending || undefined}
    />
  );
}

export function SortIndicator({
  priority,
  descending,
}: {
  priority: number;
  descending: boolean;
}) {
  const active = priority > 0;
  const ref = useActivationPop<HTMLSpanElement>(active, 0.9, 1.06);
  const [last, setLast] = useState(priority);
  if (active && last !== priority) setLast(priority);
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center [&_svg]:size-3"
    >
      <span
        ref={ref}
        className={motion.priority}
        data-inactive={!active || undefined}
      >
        <Count value={last} />
      </span>
      {active ? <DirectionArrow descending={descending} /> : <ArrowUpDownIcon />}
    </span>
  );
}
