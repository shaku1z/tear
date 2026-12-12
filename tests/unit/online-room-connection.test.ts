import { afterEach, describe, expect, it, vi } from "vitest";
import { RoomConnection } from "../../src/online/room-connection";
import { readRoomMessage, type RoomMessage, type Seat } from "../../src/online/wire";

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
    weapon: "sword",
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
