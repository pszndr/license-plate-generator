import { useTranslation } from "react-i18next";

import type { PlateHistoryEntry } from "../../shared/api/api.ts";
import "./PlateHistory.css";

export default function PlateHistory({
  history,
  newEntryId,
  selectedId,
  onSelect
}: {
  history: PlateHistoryEntry[];
  newEntryId?: number;
  selectedId?: number;
  onSelect?: (entry: PlateHistoryEntry) => void;
}) {
  const { t } = useTranslation();
  return (
    <ul className="plate-history" aria-label={t("plateHistory")}>
      {history.map(entry => (
        <li
          key={entry.id}
          className={[
            "plate-history-item",
            entry.id === newEntryId && "plate-history-item--new",
            entry.id === selectedId && "plate-history-item--selected"
          ]
            .filter(Boolean)
            .join(" ")}
        >
          <button
            type="button"
            className="plate-history-button"
            aria-current={entry.id === selectedId ? "true" : undefined}
            onClick={() => onSelect?.(entry)}
          >
            <span className="plate-history-plate">{entry.plate}</span>{" "}
            <span className="plate-history-code">{entry.code}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
