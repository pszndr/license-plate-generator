import { useId, useState, type ReactNode } from "react";

import "./Slider.css";

type SliderProps = {
  label: ReactNode;
  // For when the visible label or readout is not enough on its own.
  ariaLabel?: string;
  formatValueText?: (value: number) => string;
  min: number;
  max: number;
  value: number;
  step?: number;
  formatValue?: (value: number) => ReactNode;
  className?: string;
  onCommit: (value: number) => void;
};

// Keeps its own value while dragging and only commits on release,
// so a drag sends one update instead of one per pixel.
export default function Slider({
  label,
  ariaLabel,
  formatValueText,
  min,
  max,
  value,
  step = 1,
  formatValue = v => v,
  className,
  onCommit
}: SliderProps) {
  const id = useId();
  const [dragValue, setDragValue] = useState<number | null>(null);
  const current = dragValue ?? value;

  const commit = () => {
    if (dragValue === null) return;
    setDragValue(null);
    if (dragValue !== value) onCommit(dragValue);
  };

  return (
    <div className={`slider${className ? ` ${className}` : ""}`}>
      <label htmlFor={id} className="slider-label">
        {label}
      </label>
      <input
        id={id}
        className="slider-input"
        type="range"
        min={min}
        max={max}
        step={step}
        value={current}
        aria-label={ariaLabel}
        aria-valuetext={formatValueText?.(current)}
        onChange={event => setDragValue(Number(event.target.value))}
        onPointerUp={commit}
        // The browser took the gesture over (e.g. to scroll), so drop the drag.
        onPointerCancel={() => setDragValue(null)}
        onKeyUp={commit}
        onBlur={commit}
      />
      <output htmlFor={id} className="slider-value">
        {formatValue(current)}
      </output>
    </div>
  );
}
