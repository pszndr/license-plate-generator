import { isIP } from "node:net";
import { hostname } from "node:os";

// Names that public DNS cannot point somewhere else.
const LOCAL_SUFFIXES = [".localhost", ".local", ".home.arpa"];

// Guards against DNS rebinding, where a website points its own domain at this
// server so the visitor's browser treats the two as the same origin.
export function isAllowedHost(
  hostHeader: string | undefined,
  allowedHosts: readonly string[]
): boolean {
  if (hostHeader === undefined) return true;
  let name: string;
  try {
    name = new URL(`http://${hostHeader}`).hostname;
  } catch {
    return false;
  }
  name = name.replace(/^\[|\]$/g, "").replace(/\.$/, "");
  return (
    isIP(name) !== 0 ||
    name === "localhost" ||
    // Single-label names, such as a machine name on the LAN.
    !name.includes(".") ||
    LOCAL_SUFFIXES.some(suffix => name.endsWith(suffix)) ||
    name === hostname().toLowerCase() ||
    allowedHosts.some(allowed => allowed.toLowerCase() === name)
  );
}
