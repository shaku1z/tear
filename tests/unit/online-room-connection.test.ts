import { afterEach, describe, expect, it, vi } from "vitest";
import { readTeammate } from "../../src/app/run/live-online-run";
import { invitedRoom, roomCodeIn, roomInvite } from "../../src/online/relay-url";
import { RoomConnection } from "../../src/online/room-connection";
import { groupRoomCode, readRoomMessage, type RoomMessage, type Seat } from "../../src/online/wire";

class RoomSocket extends EventTarget {
  static readonly OPEN = 1;
  static current: RoomSocket;
  readonly readyState = RoomSocket.OPEN;
  readonly bufferedAmount = 0;
  readonly send = vi.fn<(text: string) => void>();
  readonly close = vi.fn();

  constructor() {
    super();
    RoomSocket.current = this;
  }

  receive(message: RoomMessage): void {
    this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(message) }));
  }
}

function connect(seat: Seat) {
  vi.useFakeTimers({ toFake: ["performance", "setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
  vi.stubGlobal("WebSocket", RoomSocket);
  const onReady = vi.fn();
  const onStart = vi.fn();
  const onError = vi.fn();
  const connection = new RoomConnection({
    relay: new URL("wss://relay.example"),
    seat,
    code: "23456789abcd",
    build: "same-build",
    loadout: { weapon: "sword" },
    ticksPerSecond: 120,
    onOpen: vi.fn(),
    onReady,
    onStart,
    onReward: vi.fn(),
    onPeerLeft: vi.fn(),
    onError,
  });
  return { connection, socket: RoomSocket.current, onReady, onStart, onError };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("passing a room on", () => {
  const code = "abcd2345efgh";

  it("reads the room from its code in any case, with or without dashes, or from a whole invite link", () => {
    const link = roomInvite(new URL("https://preview.tearblade.com/"), code);
    expect(link.href).toBe("https://preview.tearblade.com/#coop=abcd2345efgh");
    expect(invitedRoom(link)).toBe(code);
    for (const text of [code, groupRoomCode(code), " ABCD-2345-EFGH ", link.href, ` ${link.href}\n`])
      expect(roomCodeIn(text)).toBe(code);
    // A link without a room, a short code and a letter outside the alphabet (l, o, 0, 1) name no room.
    for (const text of ["https://preview.tearblade.com/", "abcd2345efg", "abcd2345efgl", "", "not a link"])
      expect(roomCodeIn(text)).toBeNull();
  });

  it("shows a code as the player reads it: upper case in groups of four", () => {
    expect(groupRoomCode(code)).toBe("ABCD-2345-EFGH");
  });
});

describe("room availability", () => {
  it("offers a manual retry when a room upgrade is refused", () => {
    const { socket, onError } = connect(0);
    socket.dispatchEvent(new Event("close"));
    vi.advanceTimersByTime(30_000);
    expect(onError).toHaveBeenCalledExactlyOnceWith("Could not create a room. Try again later.");
    expect(socket.send).not.toHaveBeenCalled();
  });

  it("keeps a responsive idle match open and ends it if the open socket stops delivering messages", () => {
    const { connection, socket, onReady, onStart, onError } = connect(0);
    let forward = true;
    socket.send.mockImplementation((text) => {
      const message = readRoomMessage(text);
      if (forward && message?.type === "probe") {
        setTimeout(() => {
          socket.receive({ type: "echo", id: message.id });
        }, 50);
      }
    });
    socket.dispatchEvent(new Event("open"));
    socket.receive({ type: "paired" });
    // The hello keeps the weapon field a relay deployed before loadouts checks, with the loadout beside it.
    const hello = socket.send.mock.calls.map(([text]) => readRoomMessage(text)).find((sent) => sent?.type === "hello");
    expect(hello).toEqual({ type: "hello", build: "same-build", weapon: "sword", loadout: { weapon: "sword" } });
    socket.receive({ type: "hello", build: "same-build", weapon: "hammer" });
    socket.receive({ type: "timing", delay: 4 });
    vi.advanceTimersByTime(250);
    expect(onReady).toHaveBeenCalledOnce();
    connection.start({});
    expect(onStart).toHaveBeenCalledOnce();

    vi.advanceTimersByTime(180_000);
    expect(onError).not.toHaveBeenCalled();
    expect(socket.close).not.toHaveBeenCalled();

    forward = false;
    vi.advanceTimersByTime(30_000);
    expect(onError).toHaveBeenCalledExactlyOnceWith("The room stopped responding. Try again later.");
    expect(socket.close).toHaveBeenCalledOnce();
    const sends = socket.send.mock.calls.length;
    vi.advanceTimersByTime(30_000);
    expect(socket.send).toHaveBeenCalledTimes(sends);
  });
});

describe("a teammate's loadout", () => {
  it("brings their weapon, upgrades, trail, name and cosmetics, and refuses one this game cannot read", () => {
    const sent = {
      weapon: "hammer",
      metaRanks: { tough: 2, greed: 1 },
      restoredTrail: true,
      playerName: "  Rin  ",
      cosmetics: { trail: "trail_dusk" },
    };
    expect(readTeammate(sent)).toEqual({
      player: { weapon: "hammer", metaRanks: { tough: 2, greed: 1 }, restoredTrail: true },
      look: { playerName: "Rin", cosmetics: { trail: "trail_dusk" } },
    });
    expect(readTeammate({ weapon: "hammer" })).toEqual({
      player: { weapon: "hammer", metaRanks: {} },
      look: { playerName: "Your friend", cosmetics: {} },
    });
    // The host's difficulty is the run's, shown in the room; one that is not a difficulty id is left out.
    expect(readTeammate({ ...sent, difficulty: "hard" })?.difficulty).toBe("hard");
    expect(readTeammate({ ...sent, difficulty: "<b>HARD</b>" })).not.toHaveProperty("difficulty");
    expect(readTeammate({ ...sent, weapon: "spoon" })).toBeNull();
    expect(readTeammate({ ...sent, metaRanks: { tough: -1 } })).toBeNull();
    expect(
      readTeammate({
        ...sent,
        cosmetics: Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`s${String(i)}`, "x"])),
      }),
    ).toBeNull();
  });
});
