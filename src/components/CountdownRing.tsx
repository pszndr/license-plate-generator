import { useEffect, useState } from "react";

import type { NextPlate } from "../hooks/useLatestPlate.ts";
import "./CountdownRing.css";

const RADIUS = 15;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export default function CountdownRing({
  nextPlate,
  label,
  paused = false
}: {
  nextPlate: NextPlate | null;
  label: string;
  paused?: boolean;
}) {
  const [now, setNow] = useState(() => Date.now());

  // Stopping the ticks freezes the ring at the last drawn value.
  useEffect(() => {
    if (paused) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(timer);
  }, [paused]);

  const intervalMs = (nextPlate?.intervalSeconds ?? 0) * 1000;
  const remainingMs = nextPlate
    ? Math.max(0, Date.parse(nextPlate.at) - now)
    : 0;
  const fraction = intervalMs > 0 ? Math.min(1, remainingMs / intervalMs) : 0;

  return (
    <svg
      viewBox="0 0 36 36"
      className="countdown-ring"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={nextPlate?.intervalSeconds ?? 0}
      aria-valuenow={Math.ceil(remainingMs / 1000)}
    >
      <circle className="countdown-ring-track" cx="18" cy="18" r={RADIUS} />
      <circle
        className="countdown-ring-progress"
        cx="18"
        cy="18"
        r={RADIUS}
        strokeDasharray={CIRCUMFERENCE}
        strokeDashoffset={CIRCUMFERENCE * (1 - fraction)}
      />
    </svg>
  );
}
