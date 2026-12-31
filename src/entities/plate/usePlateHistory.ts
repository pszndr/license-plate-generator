import { useEffect, useRef, useState } from "react";

import type { PlateHistoryEntry } from "../../shared/api/api.ts";
import { getSocket } from "../../shared/api/socket.ts";

// The server owns the history and pushes the full list on connect, after every
// new plate, and in response to requestState.
export function usePlateHistory(): {
  history: PlateHistoryEntry[];
  newEntryId?: number;
} {
  const [history, setHistory] = useState<PlateHistoryEntry[]>([]);
  const [newEntryId, setNewEntryId] = useState<number | undefined>(undefined);
  const previousFirstId = useRef<number | undefined>(undefined);

  useEffect(() => {
    const socket = getSocket();
    const onHistory = (next: PlateHistoryEntry[]) => {
      const firstId = next[0]?.id;
      const previousId = previousFirstId.current;
      setNewEntryId(
        firstId !== undefined &&
          previousId !== undefined &&
          firstId > previousId
          ? firstId
          : undefined
      );
      previousFirstId.current = firstId;
      setHistory(next);
    };
    // The first list after a (re)connection is a snapshot, not a new plate.
    const onConnect = () => {
      previousFirstId.current = undefined;
    };
    socket.on("connect", onConnect);
    socket.on("history", onHistory);
    if (socket.connected) socket.emit("requestState");
    return () => {
      socket.off("connect", onConnect);
      socket.off("history", onHistory);
    };
  }, []);

  return { history, newEntryId };
}
