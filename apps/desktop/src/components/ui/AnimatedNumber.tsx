import { useEffect, useRef, useState } from "react";

const DURATION_MS = 700;

/** Плавно «докручує» число до нового значення та підсвічує напрямок зміни. */
export function AnimatedNumber({
  value,
  format,
  className = "",
}: {
  value: number;
  format: (v: number) => string;
  className?: string;
}) {
  const [shown, setShown] = useState(value);
  const [flash, setFlash] = useState("");
  const shownRef = useRef(value);

  useEffect(() => {
    const from = shownRef.current;
    if (from === value) return;
    setFlash(value > from ? "flash-up" : "flash-down");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const started = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = reduced ? 1 : Math.min(1, Math.max(0, (now - started) / DURATION_MS));
      const eased = 1 - Math.pow(1 - progress, 3);
      shownRef.current = progress === 1 ? value : from + (value - from) * eased;
      setShown(shownRef.current);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return (
    <span
      className={`rounded px-0.5 tabular-nums ${flash} ${className}`}
      onAnimationEnd={() => setFlash("")}
    >
      {format(shown)}
    </span>
  );
}
