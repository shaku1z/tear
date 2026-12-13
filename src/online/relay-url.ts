import { normalizeRoomCode, ROOM_FRAGMENT } from "./wire";

export function roomRelayUrl(value: string | undefined): URL | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
    if (url.protocol === "https:") url.protocol = "wss:";
    if (url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1")) {
      url.protocol = "ws:";
    }
    return url.protocol === "wss:" || (url.protocol === "ws:" && ["localhost", "127.0.0.1"].includes(url.hostname))
      ? url
      : null;
  } catch {
    return null;
  }
}

export function roomInvite(url: URL, code: string): URL {
  const invite = new URL(url);
  invite.hash = new URLSearchParams({ [ROOM_FRAGMENT]: code }).toString();
  return invite;
}

export function invitedRoom(url: URL): string | null {
  return normalizeRoomCode(new URLSearchParams(url.hash.slice(1)).get(ROOM_FRAGMENT) ?? "");
}

/** The room in what a player typed or pasted: a code, with or without dashes, or a whole invite link. */
export function roomCodeIn(text: string): string | null {
  const code = normalizeRoomCode(text);
  if (code) return code;
  try {
    return invitedRoom(new URL(text.trim()));
  } catch {
    return null;
  }
}

export function configuredRoomRelay(): URL | null {
  const configured = import.meta.env.VITE_ONLINE_RELAY_URL as string | undefined;
  if (!configured || __TEAR_BUILD_TARGET__ !== "standalone") return null;
  return roomRelayUrl(configured);
}
