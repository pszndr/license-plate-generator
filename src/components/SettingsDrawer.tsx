import { useTranslation } from "react-i18next";

import { useSettings } from "../hooks/useSettings.ts";
import Checkbox from "./Checkbox.tsx";
import Drawer from "./Drawer.tsx";
import Select from "./Select.tsx";
import Slider from "./Slider.tsx";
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

function WeightSlider({ format, weight, share, onCommit }: WeightSliderProps) {
  return (
    <Slider
      className="weight-slider"
      label={
        <>
          <img src={`/flags/${format}.svg`} alt="" className="weight-flag" />
          {format}
        </>
      }
      min={MIN_WEIGHT}
      max={MAX_WEIGHT}
      value={weight}
      formatValue={value => (
        <>
          {value}
          <span className="weight-share">{share}%</span>
        </>
      )}
      onCommit={value => onCommit(format, value)}
    />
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

  const formats = settings?.formats ?? [];
  const weights = settings?.weights ?? {};
  const total = formats.reduce(
    (sum, format) => sum + (weights[format] ?? 0),
    0
  );

  return (
    <Drawer
      id="settings-drawer"
      open={open}
      onClose={onClose}
      title={t("settings")}
      closeLabel={t("closeSettings")}
    >
      <p className="settings-hint">{t("settingsSyncNotice")}</p>

      {settings && (
        <section>
          <Select
            label={t("language")}
            value={settings.language}
            options={settings.languages.map(code => ({
              value: code,
              label: LANGUAGE_NAMES[code] ?? code
            }))}
            onChange={saveLanguage}
          />
        </section>
      )}

      {settings && (
        <section>
          <Slider
            className="interval-slider"
            label={t("updateFrequency")}
            min={MIN_INTERVAL}
            max={MAX_INTERVAL}
            value={settings.interval}
            formatValue={seconds => t("secondsValue", { seconds })}
            onCommit={saveInterval}
          />
        </section>
      )}

      {settings && (
        <section>
          <Checkbox
            label={t("clockOnlyOnNewPlate")}
            checked={settings.clockOnPlateChange}
            onChange={saveClockOnPlateChange}
          />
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
    </Drawer>
  );
}
