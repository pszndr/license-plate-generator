import { timingSafeEqual } from "node:crypto";

// Returns true when the request may change settings. With no expected token
// configured (SETTINGS_TOKEN unset or empty) the endpoint stays open, as before.
export function isAuthorized(
  expectedToken: string | undefined,
  authorizationHeader: string | undefined
): boolean {
  if (expectedToken === undefined || expectedToken === "") return true;
  const match = /^Bearer (.+)$/.exec(authorizationHeader ?? "");
  if (match === null) return false;
  const provided = Buffer.from(match[1]);
  const expected = Buffer.from(expectedToken);
  if (provided.length !== expected.length) return false;
  return timingSafeEqual(provided, expected);
}
