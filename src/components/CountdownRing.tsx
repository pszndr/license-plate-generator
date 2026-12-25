import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import type { NextPlate } from "../hooks/useLatestPlate.ts";
import "./CountdownRing.css";

const RADIUS = 15;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const remainingMs = (nextPlate: NextPlate | null) =>
  nextPlate ? Math.max(0, nextPlate.deadline - Date.now()) : 0;

export default function CountdownRing({
  nextPlate,
  label,
  paused = false
}: {
  nextPlate: NextPlate | null;
  label: string;
  paused?: boolean;
}) {
  const { t } = useTranslation();
  const [secondsLeft, setSecondsLeft] = useState(0);

  // Only the whole seconds are state, so most ticks do not render anything.
  useEffect(() => {
    if (paused) return;
    const update = () =>
      setSecondsLeft(Math.ceil(remainingMs(nextPlate) / 1000));
    update();
    const timer = setInterval(update, 100);
    return () => clearInterval(timer);
  }, [nextPlate, paused]);

  // CSS draws the ring; a negative delay starts it part of the way through.
  // Pausing restarts it too, which freezes it where it is now.
  const intervalMs = (nextPlate?.intervalSeconds ?? 0) * 1000;
  const elapsedMs = useMemo(
    () => Math.max(0, intervalMs - remainingMs(nextPlate)),
    [nextPlate, intervalMs, paused]
  );

  return (
    <svg
      viewBox="0 0 36 36"
      className="countdown-ring"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={nextPlate?.intervalSeconds ?? 0}
      aria-valuenow={secondsLeft}
      aria-valuetext={t("secondsValue", { seconds: secondsLeft })}
    >
      <circle className="countdown-ring-track" cx="18" cy="18" r={RADIUS} />
      <circle
        key={`${nextPlate?.deadline} ${paused}`}
        className="countdown-ring-progress"
        cx="18"
        cy="18"
        r={RADIUS}
        strokeDasharray={CIRCUMFERENCE}
        strokeDashoffset={CIRCUMFERENCE}
        style={
          nextPlate
            ? {
                animationName: "countdown-ring-drain",
                animationDuration: `${intervalMs}ms`,
                animationDelay: `${-elapsedMs}ms`,
                animationPlayState: paused ? "paused" : "running"
              }
            : undefined
        }
      />
    </svg>
  );
}
