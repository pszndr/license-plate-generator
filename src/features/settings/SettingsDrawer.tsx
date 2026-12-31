import { useTranslation } from "react-i18next";

import {
  MAX_INTERVAL,
  MAX_WEIGHT,
  MIN_INTERVAL,
  MIN_WEIGHT,
  type Language
} from "../../../shared/limits.ts";
import { useSettings } from "./useSettings.ts";
import Checkbox from "../../shared/ui/Checkbox.tsx";
import Drawer from "../../shared/ui/Drawer.tsx";
import Select from "../../shared/ui/Select.tsx";
import Slider from "../../shared/ui/Slider.tsx";
import "./SettingsDrawer.css";

// Shown in their own names so each one stays recognizable from any language.
const LANGUAGE_NAMES: Record<Language, string> = {
  "pt-BR": "Português (Brasil)",
  es: "Español",
  "en-US": "English (US)"
};

type WeightSliderProps = {
  format: string;
  country: string;
  weight: number;
  share: number;
  onCommit: (format: string, weight: number) => void;
};

function WeightSlider({
  format,
  country,
  weight,
  share,
  onCommit
}: WeightSliderProps) {
  return (
    <Slider
      className="weight-slider"
      label={
        <>
          <img src={`/flags/${format}.svg`} alt="" className="weight-flag" />
          {format}
        </>
      }
      // Keeps the visible code in the name, for voice control.
      ariaLabel={`${country} (${format})`}
      formatValueText={value => `${value}, ${share}%`}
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
  const { t, i18n } = useTranslation();
  // Format codes are also ISO region codes.
  const countryNames = new Intl.DisplayNames(i18n.language, { type: "region" });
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
      {error && (
        <p role="alert" className="settings-error">
          {error}
        </p>
      )}

      {settings && (
        <section>
          <Select
            label={t("language")}
            value={settings.language}
            options={settings.languages.map(code => ({
              value: code,
              label: LANGUAGE_NAMES[code]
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
            formatValueText={seconds => t("secondsValue", { seconds })}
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
        {settings ? (
          formats.map(format => (
            <WeightSlider
              key={format}
              format={format}
              country={countryNames.of(format) ?? format}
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
