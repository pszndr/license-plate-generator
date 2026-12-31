import { io, type Socket } from "socket.io-client";

import type {
  ClientToServerEvents,
  ServerToClientEvents
} from "../../../shared/protocol.ts";

export type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socket: AppSocket | undefined;

// One connection per page, shared by every hook that listens to the server.
// Hooks add and remove their own listeners instead of disconnecting it.
export function getSocket(): AppSocket {
  socket ??= io();
  return socket;
}
