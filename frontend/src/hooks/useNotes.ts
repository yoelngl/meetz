import api from "@/lib/axios";
import type { Note } from "@/types";

export async function getNote(meetingId: string): Promise<Note> {
  const res = await api.get<Note>(`/meetings/${meetingId}/notes`);
  return res.data;
}

export interface NoteBroadcast {
  content: string;
  user_id: string;
  updated_at: string;
}

// wsURL builds a ws:// or wss:// URL from VITE_API_URL. The API URL is
// served as http(s)://...; we swap the protocol.
function wsURL(meetingId: string, token: string): string {
  const apiUrl = import.meta.env.VITE_API_URL ?? "http://localhost:3000";
  const wsBase = apiUrl.replace(/^http/, "ws");
  return `${wsBase}/meetings/${meetingId}/notes/ws?token=${encodeURIComponent(token)}`;
}

export interface NoteSocket {
  send: (content: string) => void;
  close: () => void;
}

/**
 * Open a WebSocket to the meeting's notes feed. onMessage receives every
 * broadcast from OTHER clients (the server filters out the sender).
 * onStateChange reports "open" | "closed" | "error".
 */
export function connectNoteWS(
  meetingId: string,
  token: string,
  onMessage: (msg: NoteBroadcast) => void,
  onStateChange?: (state: "open" | "closed" | "error") => void,
): NoteSocket {
  const ws = new WebSocket(wsURL(meetingId, token));

  ws.addEventListener("open", () => onStateChange?.("open"));
  ws.addEventListener("close", () => onStateChange?.("closed"));
  ws.addEventListener("error", () => onStateChange?.("error"));
  ws.addEventListener("message", (ev) => {
    try {
      const parsed: NoteBroadcast = JSON.parse(ev.data);
      onMessage(parsed);
    } catch {
      /* ignore malformed */
    }
  });

  return {
    send: (content: string) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ content }));
      }
    },
    close: () => ws.close(),
  };
}
