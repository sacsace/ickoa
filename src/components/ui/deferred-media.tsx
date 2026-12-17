"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** The parent reserves the full thumbnail area, including before hydration. */
export function DeferredMedia({ children, eager }: { children: ReactNode; eager?: boolean }) {
  const frame = useRef<HTMLDivElement>(null);
  const [nearby, setNearby] = useState(false);
  useEffect(() => {
    if (eager || nearby || !frame.current) return;
    if (!("IntersectionObserver" in window)) {
      const id = requestAnimationFrame(() => setNearby(true));
      return () => cancelAnimationFrame(id);
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setNearby(true);
    }, { rootMargin: "240px 0px" });
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, [eager, nearby]);

  if (eager || nearby) return children;
  return <div ref={frame} className="absolute inset-0" aria-hidden />;
}
