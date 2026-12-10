import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { useSettings } from "../hooks/useSettings.ts";
import "./SettingsDrawer.css";

const MIN_WEIGHT = 0;
const MAX_WEIGHT = 100;
const MIN_INTERVAL = 1;
const MAX_INTERVAL = 60;

// Shown in their own names so each one stays recognizable from any language.
const LANGUAGE_NAMES: Record<string, string> = {
  "pt-BR": "Português (Brasil)",
  es: "Español",
  "en-US": "English (US)"
};

type WeightSliderProps = {
  format: string;
  weight: number;
  share: number;
  onCommit: (format: string, weight: number) => void;
};

// The slider keeps its own value while dragging and only commits on release,
// so a drag sends one update instead of one per pixel.
function WeightSlider({ format, weight, share, onCommit }: WeightSliderProps) {
  const [dragValue, setDragValue] = useState<number | null>(null);
  const value = dragValue ?? weight;
  const inputId = `weight-${format}`;

  const commit = () => {
    if (dragValue === null) return;
    setDragValue(null);
    if (dragValue !== weight) onCommit(format, dragValue);
  };

  return (
    <div className="weight-slider">
      <label htmlFor={inputId} className="weight-label">
        <img src={`/flags/${format}.svg`} alt="" className="weight-flag" />
        {format}
      </label>
      <input
        id={inputId}
        type="range"
        min={MIN_WEIGHT}
        max={MAX_WEIGHT}
        step={1}
        value={value}
        onChange={event => setDragValue(Number(event.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
      />
      <output htmlFor={inputId} className="weight-value">
        {value}
      </output>
      <span className="weight-share">{share}%</span>
    </div>
  );
}

type IntervalSliderProps = {
  seconds: number;
  onCommit: (seconds: number) => void;
};

// Same commit-on-release behavior as WeightSlider: one save per drag.
function IntervalSlider({ seconds, onCommit }: IntervalSliderProps) {
  const { t } = useTranslation();
  const [dragValue, setDragValue] = useState<number | null>(null);
  const value = dragValue ?? seconds;

  const commit = () => {
    if (dragValue === null) return;
    setDragValue(null);
    if (dragValue !== seconds) onCommit(dragValue);
  };

  return (
    <section>
      <h3 id="interval-title">{t("updateFrequency")}</h3>
      <div className="interval-slider">
        <input
          id="interval-input"
          aria-labelledby="interval-title"
          type="range"
          min={MIN_INTERVAL}
          max={MAX_INTERVAL}
          step={1}
          value={value}
          onChange={event => setDragValue(Number(event.target.value))}
          onPointerUp={commit}
          onKeyUp={commit}
          onBlur={commit}
        />
        <output htmlFor="interval-input" className="interval-value">
          {t("secondsValue", { seconds: value })}
        </output>
      </div>
    </section>
  );
}

type SettingsDrawerProps = {
  open: boolean;
  onClose: () => void;
};

export default function SettingsDrawer({ open, onClose }: SettingsDrawerProps) {
  const { t } = useTranslation();
  const {
    settings,
    error,
    saveWeights,
    saveLanguage,
    saveInterval,
    saveClockOnPlateChange
  } = useSettings();
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const formats = settings?.formats ?? [];
  const weights = settings?.weights ?? {};
  const total = formats.reduce(
    (sum, format) => sum + (weights[format] ?? 0),
    0
  );

  return (
    <>
      <div
        className={`settings-backdrop${open ? " open" : ""}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        id="settings-drawer"
        className={`settings-drawer${open ? " open" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        // Keeps keyboard focus and screen readers out of the drawer while closed.
        inert={!open}
      >
        <header className="settings-header">
          <h2 id="settings-title">{t("settings")}</h2>
          <button
            ref={closeButtonRef}
            type="button"
            className="settings-close"
            aria-label={t("closeSettings")}
            onClick={onClose}
          >
            ×
          </button>
        </header>

        <p className="settings-hint">{t("settingsSyncNotice")}</p>

        <section>
          <h3 id="language-title">{t("language")}</h3>
          {settings && (
            <select
              id="language-select"
              aria-labelledby="language-title"
              className="language-select"
              value={settings.language}
              onChange={event => saveLanguage(event.target.value)}
            >
              {settings.languages.map(code => (
                <option key={code} value={code}>
                  {LANGUAGE_NAMES[code] ?? code}
                </option>
              ))}
            </select>
          )}
        </section>

        {settings && (
          <IntervalSlider seconds={settings.interval} onCommit={saveInterval} />
        )}

        {settings && (
          <section>
            <label className="clock-option">
              <input
                type="checkbox"
                checked={settings.clockOnPlateChange}
                onChange={event => saveClockOnPlateChange(event.target.checked)}
              />
              {t("clockOnlyOnNewPlate")}
            </label>
          </section>
        )}

        <section>
          <h3>{t("plateFormatWeights")}</h3>
          <p className="settings-hint">
            {t("aHigherWeightMakesThatFormatAppearMore")}
          </p>
          {error && (
            <p role="alert" className="settings-error">
              {error}
            </p>
          )}
          {settings ? (
            formats.map(format => (
              <WeightSlider
                key={format}
                format={format}
                weight={weights[format] ?? 0}
                share={
                  total > 0
                    ? Math.round(((weights[format] ?? 0) / total) * 100)
                    : 0
                }
                onCommit={(code, weight) => saveWeights({ [code]: weight })}
              />
            ))
          ) : (
            <p>{t("loadingSettings")}</p>
          )}
        </section>
      </aside>
    </>
  );
}
