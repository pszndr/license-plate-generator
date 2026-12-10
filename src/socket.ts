import { io, type Socket } from "socket.io-client";

let socket: Socket | undefined;

// One connection per page, shared by every hook that listens to the server.
// Hooks add and remove their own listeners instead of disconnecting it.
export function getSocket(): Socket {
  socket ??= io();
  return socket;
}
