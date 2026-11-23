import { useEffect, useState } from "react";
import { animate, useReducedMotion } from "framer-motion";

/** Eases a number from its previous value to `target`; jumps straight there under reduced motion. */
export function useCountUp(target: number, duration = 0.9): number {
  const reduce = useReducedMotion();
  const [value, setValue] = useState(reduce ? target : 0);

  useEffect(() => {
    if (reduce) {
      setValue(target);
      return;
    }
    const controls = animate(value, target, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: setValue,
    });
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- animate from wherever we are now
  }, [target, duration, reduce]);

  return value;
}
