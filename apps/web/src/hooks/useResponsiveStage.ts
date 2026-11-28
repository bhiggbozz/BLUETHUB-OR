import { useEffect, useRef, useState } from "react";

/** `inset` is subtracted from the measured size on each axis (legacy callers
 * relied on 14px of breathing room inside a padded wrapper). */
export function useResponsiveStage(minWidth = 400, minHeight = 400, inset = 14) {
  const parentRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({
    width: minWidth,
    height: minHeight,
  });

  useEffect(() => {
    const element = parentRef.current;
    if (!element) return;

    const updateDimensions = () => {
      const rect = element.getBoundingClientRect();
      setDimensions({
        width: Math.max(Math.floor(rect.width - inset), minWidth),
        height: Math.max(Math.floor(rect.height - inset), minHeight),
      });
    };

    updateDimensions();

    const resizeObserver = new ResizeObserver(updateDimensions);
    resizeObserver.observe(element);

    return () => {
      resizeObserver.disconnect();
    };
  }, [minWidth, minHeight, inset]);

  return { parentRef, dimensions };
}