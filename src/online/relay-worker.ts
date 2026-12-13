import { MAX_WIRE_LENGTH, normalizeRoomCode, pairedMessage, readRoomMessage, ROOM_PATH } from "./wire";

interface RoomNamespace {
  getByName(name: string): { fetch(request: Request): Promise<Response> };
}
interface RelayEnv {
  readonly ROOMS: RoomNamespace;
  readonly ALLOWED_ORIGINS: string;
}
interface RoomState {
  acceptWebSocket(socket: WebSocket, tags: string[]): void;
  getWebSockets(tag?: string): WebSocket[];
}
declare const WebSocketPair: new () => { 0: WebSocket; 1: WebSocket };

export default {
  async fetch(request: Request, env: RelayEnv): Promise<Response> {
    if (request.method !== "GET" || request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("WebSocket upgrade required", { status: 426 });
    }
    const origin = request.headers.get("Origin");
    if (!origin || !env.ALLOWED_ORIGINS.split(",").some((allowed) => allowed.trim() === origin)) {
      return new Response("Origin not allowed", { status: 403 });
    }
    const { pathname, searchParams } = new URL(request.url);
    const code = pathname.startsWith(ROOM_PATH) ? pathname.slice(ROOM_PATH.length) : "";
    const seat = searchParams.get("seat");
    if (normalizeRoomCode(code) !== code || (seat !== "host" && seat !== "guest")) {
      return new Response("Room not found", { status: 404 });
    }
    return env.ROOMS.getByName(code).fetch(request);
  },
};

export class EndlessRoom {
  constructor(readonly state: RoomState) {}

  fetch(request: Request): Response {
    const seat = new URL(request.url).searchParams.get("seat");
    const host = this.state.getWebSockets("host")[0];
    const guest = this.state.getWebSockets("guest")[0];
    if (seat === "host" && (host || guest)) return new Response("Room already exists", { status: 409 });
    if (seat === "guest" && (!host || guest || this.#used(host))) {
      return new Response("Room is no longer available", { status: 404 });
    }
    if (seat !== "host" && seat !== "guest") return new Response("Seat not found", { status: 404 });

    const pair = new WebSocketPair();
    this.state.acceptWebSocket(pair[1], [seat]);
    if (seat === "guest" && host) {
      this.#markUsed(host);
      this.#peerSend(host, pairedMessage());
      this.#peerSend(pair[1], pairedMessage());
    }
    const upgrade: ResponseInit & { webSocket: WebSocket } = { status: 101, webSocket: pair[0] };
    return new Response(null, upgrade);
  }

  webSocketMessage(socket: WebSocket, text: string | ArrayBuffer): void {
    if (typeof text !== "string" || text.length > MAX_WIRE_LENGTH) {
      socket.close(1009, "Message too large");
      return;
    }
    const message = readRoomMessage(text);
    const host = this.state.getWebSockets("host")[0];
    if (
      !message ||
      message.type === "paired" ||
      message.type === "peer-left" ||
      (message.type === "start" && socket !== host)
    ) {
      socket.close(1008, "Invalid room message");
      return;
    }
    const peer = this.state.getWebSockets().find((member) => member !== socket);
    // Forward in WebSocket order. In particular the last frame always precedes peer-left.
    if (peer) this.#peerSend(peer, text);
  }

  webSocketClose(socket: WebSocket): void {
    this.#notifyPeer(socket);
  }

  webSocketError(socket: WebSocket): void {
    this.#notifyPeer(socket);
  }

  #notifyPeer(socket: WebSocket): void {
    const peer = this.state.getWebSockets().find((member) => member !== socket);
    if (peer) this.#peerSend(peer, '{"type":"peer-left"}');
  }

  #peerSend(peer: WebSocket, message: string): void {
    if (peer.readyState === WebSocket.OPEN) peer.send(message);
  }

  #used(socket: WebSocket): boolean {
    return (socket as RoomSocket).deserializeAttachment() === true;
  }

  #markUsed(socket: WebSocket): void {
    (socket as RoomSocket).serializeAttachment(true);
  }
}

interface RoomSocket extends WebSocket {
  serializeAttachment(used: boolean): void;
  deserializeAttachment(): unknown;
}
