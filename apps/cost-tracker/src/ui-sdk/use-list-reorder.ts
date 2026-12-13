"use client";

import { useLayoutEffect, useRef } from "react";

import { motionFor } from "@/ui-sdk/interaction-motion";

export function useListReorder(sequence: string) {
  const ref = useRef<HTMLOListElement>(null);
  const animations = useRef(new WeakMap<HTMLElement, Animation>());
  const positions = useRef(new Map<HTMLElement, number>());
  useLayoutEffect(() => {
    const list = ref.current;
    if (!list) return;
    const motion = motionFor(list);
    const previous = positions.current;
    const rows = Array.from(list.children).filter(
      (row): row is HTMLElement => row instanceof HTMLElement,
    );
    const next = new Map(rows.map((row) => [row, row.offsetTop]));
    positions.current = next;
    if (!previous.size) return;
    const top = list.getBoundingClientRect().top;
    // Include any unfinished translation before cancelling, so fast clicks retarget.
    const changes = rows.map((row) => {
      const before = previous.get(row);
      const after = next.get(row) ?? 0;
      const offset = row.getBoundingClientRect().top - top - after;
      return {
        row,
        added: before === undefined,
        delta: (before ?? after) - after + offset,
      };
    });
    for (const { row, added, delta } of changes) {
      animations.current.get(row)?.cancel();
      if (!motion || (!added && Math.abs(delta) < 0.5)) continue;
      const { reduced, easing } = motion;
      const frames: PropertyIndexedKeyframes = reduced
        ? { opacity: [0.65, 1] }
        : added
          ? { opacity: [0, 1], transform: ["scale(0.97)", "scale(1)"] }
          : { transform: [`translateY(${delta}px)`, "translateY(0)"] };
      animations.current.set(
        row,
        row.animate(frames, {
          duration: reduced ? 90 : added ? 160 : 220,
          easing,
        }),
      );
    }
  }, [sequence]);
  return ref;
}
