import type { Seat } from "./wire";

interface RoomActions {
  readonly host: () => void;
  readonly join: (code: string) => void;
  readonly leave: () => void;
}

export function createOnlineRoomDialog(document: Document, actions: RoomActions) {
  const dialog = document.createElement("dialog");
  dialog.setAttribute("aria-labelledby", "online-room-title");
  dialog.className = "online-room";
  const title = document.createElement("h2");
  title.id = "online-room-title";
  title.textContent = "Invite a friend";
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  const content = document.createElement("div");
  dialog.append(title, status, content);
  const close = () => {
    actions.leave();
    dialog.close();
  };
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });
  const hud = document.createElement("output");
  hud.className = "online-room-status";
  hud.hidden = true;
  let playingText = "";
  const style = document.createElement("style");
  style.textContent = `
    .online-room {
      box-sizing: border-box;
      width: min(31rem, calc(100% - 2rem));
      max-height: calc(100% - 2rem);
      padding: 1.5rem;
      border: 1px solid #887644;
      background: #f7f3e9;
      color: #171612;
      font: 1rem / 1.5 ui-monospace, monospace;
    }
    .online-room::backdrop { background: #14141396; }
    .online-room h2 { margin: 0 0 0.5rem; }
    .online-room form, .online-room div { display: grid; gap: 0.65rem; }
    .online-room button, .online-room input { font: inherit; color: inherit; }
    .online-room button { min-height: 2.75rem; background: transparent; border: 1px solid #887644; }
    .online-room button:first-of-type { background: #e4cb84; }
    .online-room input { min-width: 0; padding: 0.35rem; background: #fffdfa; border: 1px solid #887644; }
    .online-room :focus-visible { outline: 3px solid #1c7481; outline-offset: 2px; }
    .online-room-status {
      position: fixed; z-index: 10; right: max(1rem, env(safe-area-inset-right));
      bottom: max(0.5rem, env(safe-area-inset-bottom)); pointer-events: none;
      background: #f7f3e9; color: #171612; padding: 0.25rem 0.65rem;
      font: 0.85rem / 1.4 ui-monospace, monospace;
    }
  `;
  document.head.append(style);
  document.body.append(dialog, hud);

  function button(label: string, action: () => void): HTMLButtonElement {
    const element = document.createElement("button");
    element.type = "button";
    element.textContent = label;
    element.addEventListener("click", action);
    return element;
  }

  function show(message: string, ...children: HTMLElement[]): void {
    status.textContent = message;
    content.replaceChildren(...children, button("Back", close));
    if (!dialog.open) dialog.showModal();
  }

  return {
    lobby(message = "Create a private room or enter your friend's code.", code = ""): void {
      const form = document.createElement("form");
      const label = document.createElement("label");
      label.htmlFor = "online-room-code";
      label.textContent = "Invite code";
      const input = document.createElement("input");
      input.id = label.htmlFor;
      input.value = code;
      input.spellcheck = false;
      input.autocomplete = "off";
      input.maxLength = 18;
      input.required = true;
      const join = document.createElement("button");
      join.type = "submit";
      join.textContent = "Join room";
      form.append(label, input, join);
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        actions.join(input.value);
      });
      show(message, ...(code ? [] : [button("Create room", actions.host)]), form);
      if (code) join.focus();
    },
    connecting(seat: Seat, code: string, invite: string | undefined): void {
      const label = document.createElement("p");
      label.textContent = `Room ${
        code
          .toUpperCase()
          .match(/.{1,4}/g)
          ?.join("-") ?? code
      }`;
      if (invite === undefined) {
        show("Joining room…", label);
        return;
      }
      const link = document.createElement("input");
      link.readOnly = true;
      link.value = invite;
      link.setAttribute("aria-label", "Invite link");
      link.addEventListener("focus", () => {
        link.select();
      });
      const copy = button("Copy invite link", () => {
        void document.defaultView?.navigator.clipboard.writeText(invite).then(
          () => {
            copy.textContent = "Link copied";
          },
          () => {
            link.select();
          },
        );
      });
      show(seat === 0 ? "Creating room…" : "Joining room…", label, link, copy);
    },
    waiting(seat: Seat): void {
      status.textContent = seat === 0 ? "Waiting for your friend to join." : "Measuring the connection…";
    },
    ready(seat: Seat, delay: number, roundTripMs: number, start: () => void): void {
      const detail = `${String(Math.round(roundTripMs))} ms ping · ${String(delay)} ticks input delay`;
      if (seat === 0) show(`Your friend joined. ${detail}`, button("Start Endless", start));
      else show(`Waiting for the host to start. ${detail}`);
    },
    closeLobby: () => {
      dialog.close();
    },
    playing(seat: Seat, delay: number): void {
      playingText = `Player ${String(seat + 1)} · ${String(delay)} ticks input delay`;
      hud.hidden = false;
      hud.textContent = playingText;
    },
    reward(waiting: boolean): void {
      const next = waiting ? `${playingText} · Waiting for teammate` : playingText;
      if (hud.textContent !== next) hud.textContent = next;
    },
    left(): void {
      hud.textContent = "Your teammate left the room.";
    },
    hideStatus(): void {
      hud.hidden = true;
    },
  };
}
