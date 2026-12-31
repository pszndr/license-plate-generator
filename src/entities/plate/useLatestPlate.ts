import { useEffect, useState } from "react";

import type { NextPlateDue } from "../../../shared/protocol.ts";
import type { LatestPlate } from "../../shared/api/api.ts";
import { getSocket } from "../../shared/api/socket.ts";
import type { ServerTime } from "../../shared/lib/serverTime.ts";

// Kept as data rather than text so the viewer can translate it in its own language.
export type ServerClock =
  | { status: "connecting" }
  | { status: "unavailable" }
  | ({ status: "connected" } & ServerTime);

// `deadline` is on this browser's clock.
export type NextPlate = { deadline: number; intervalSeconds: number };

export function useLatestPlate(): LatestPlate & {
  serverClock: ServerClock;
  nextPlate: NextPlate | null;
} {
  const [latest, setLatest] = useState<LatestPlate>({
    plate: "",
    country: "",
    code: "",
    backgroundColor: ""
  });
  const [serverClock, setServerClock] = useState<ServerClock>({
    status: "connecting"
  });
  const [nextPlate, setNextPlate] = useState<NextPlate | null>(null);

  useEffect(() => {
    // Same origin as the page, so every tab subscribes to the same server-side plate.
    const socket = getSocket();
    const onGenerate = (next: LatestPlate) => setLatest(next);
    const onServerTime = (next: ServerTime) =>
      setServerClock({ status: "connected", ...next });
    const onDisconnect = () => {
      setServerClock({ status: "unavailable" });
      // Nothing is due while the server can't be reached.
      setNextPlate(null);
    };
    const onNextPlate = ({ remainingMs, intervalSeconds }: NextPlateDue) =>
      setNextPlate({ deadline: Date.now() + remainingMs, intervalSeconds });
    socket.on("generate", onGenerate);
    socket.on("serverTime", onServerTime);
    socket.on("nextPlate", onNextPlate);
    socket.on("disconnect", onDisconnect);
    socket.on("connect_error", onDisconnect);
    if (socket.connected) socket.emit("requestState");

    return () => {
      socket.off("generate", onGenerate);
      socket.off("serverTime", onServerTime);
      socket.off("nextPlate", onNextPlate);
      socket.off("disconnect", onDisconnect);
      socket.off("connect_error", onDisconnect);
    };
  }, []);

  return { ...latest, serverClock, nextPlate };
}
