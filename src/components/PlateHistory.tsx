import { useTranslation } from "react-i18next";

import type { PlateHistoryEntry } from "../api.ts";
import "./PlateHistory.css";

export default function PlateHistory({
  history,
  newEntryId
}: {
  history: PlateHistoryEntry[];
  newEntryId?: number;
}) {
  const { t } = useTranslation();
  return (
    <ul className="plate-history" aria-label={t("plateHistory")}>
      {history.map(entry => (
        <li
          key={entry.id}
          className={
            entry.id === newEntryId
              ? "plate-history-item plate-history-item--new"
              : "plate-history-item"
          }
        >
          <span className="plate-history-plate">{entry.plate}</span>{" "}
          <span className="plate-history-code">{entry.code}</span>
        </li>
      ))}
    </ul>
  );
}
