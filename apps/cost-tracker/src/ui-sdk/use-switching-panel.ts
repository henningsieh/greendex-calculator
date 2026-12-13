"use client";

import { useLayoutEffect, useRef, useState } from "react";

import { motionFor } from "@/ui-sdk/interaction-motion";

export function useSwitchingPanel<T extends string>() {
  const ref = useRef<HTMLDivElement>(null);
  const [panel, setPanel] = useState<T | null>(null);
  const [closing, setClosing] = useState(false);
  const from = useRef(0);

  function toggle(next: T) {
    from.current = ref.current?.getBoundingClientRect().height ?? 0;
    if (panel === next && !closing) {
      if (ref.current && motionFor(ref.current)) setClosing(true);
      else setPanel(null);
    } else {
      setClosing(false);
      setPanel(next);
    }
  }

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || !panel) return;
    const motion = motionFor(element);
    if (!motion) return;
    const { reduced, easing } = motion;
    const frames: Keyframe[] = reduced
      ? [{ opacity: closing ? 1 : 0 }, { opacity: closing ? 0 : 1 }]
      : closing
        ? [
            { height: from.current + "px", opacity: 1, overflow: "clip" },
            { height: "0px", opacity: 0, overflow: "clip" },
          ]
        : [
            { height: from.current + "px", overflow: "clip" },
            {
              height: element.getBoundingClientRect().height + "px",
              overflow: "clip",
            },
          ];
    const resize = element.animate(frames, {
      duration: reduced ? 90 : closing ? 120 : 200,
      fill: closing ? "forwards" : "none",
      easing,
    });
    const entrance =
      !closing && !reduced
        ? element.firstElementChild?.animate(
            [
              { opacity: 0, transform: "translateY(-4px)" },
              { opacity: 1, transform: "none" },
            ],
            { duration: 140, easing },
          )
        : null;
    if (closing)
      resize.onfinish = () => {
        setPanel(null);
        setClosing(false);
      };
    return () => {
      resize.onfinish = null;
      resize.cancel();
      entrance?.cancel();
    };
  }, [panel, closing]);
  return { panel, closing, ref, toggle };
}
