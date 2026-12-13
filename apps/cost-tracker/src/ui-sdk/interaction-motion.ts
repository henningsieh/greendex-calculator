"use client";

import { useLayoutEffect, useRef, type SyntheticEvent } from "react";

// Keep modality local to a control group, including popups in its top layer.
export const motionInput = {
  onPointerDownCapture(event: SyntheticEvent<HTMLElement>) {
    event.currentTarget.dataset.pointerMotion = "";
  },
  onKeyDownCapture(event: SyntheticEvent<HTMLElement>) {
    delete event.currentTarget.dataset.pointerMotion;
  },
};

export function motionFor(element: Element) {
  if (!element.animate || !element.closest("[data-pointer-motion]")) return null;
  return {
    reduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    easing: getComputedStyle(element).getPropertyValue("--ease-out").trim(),
  };
}

export function useActivationPop<T extends Element>(
  active: boolean,
  start: number,
  peak: number,
) {
  const ref = useRef<T>(null);
  const previous = useRef(active);
  useLayoutEffect(() => {
    const entering = active && !previous.current;
    previous.current = active;
    const element = ref.current;
    if (!entering || !element) return;
    const motion = motionFor(element);
    if (!motion) return;
    const animation = motion.reduced
      ? element.animate(
          { opacity: [0.5, 1] },
          { duration: 90, easing: motion.easing },
        )
      : element.animate(
          [
            { transform: `scale(${start})`, easing: motion.easing },
            { transform: `scale(${peak})`, offset: 0.65, easing: motion.easing },
            { transform: "scale(1)" },
          ],
          { duration: 150 },
        );
    return () => animation.cancel();
  }, [active, start, peak]);
  return ref;
}
