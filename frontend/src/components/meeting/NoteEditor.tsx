import { useEffect, useRef, useState } from "react";
import { Wifi, WifiOff, Loader2 } from "lucide-react";

import { getNote, connectNoteWS, type NoteSocket } from "@/hooks/useNotes";
import { useAuthStore } from "@/store/authStore";
import { Textarea } from "@/components/ui/textarea";

interface Props {
  meetingId: string;
  readOnly?: boolean;
}

type ConnState = "connecting" | "open" | "closed";

export default function NoteEditor({ meetingId, readOnly = false }: Props) {
  const token = useAuthStore((s) => s.token);
  const currentUserId = useAuthStore((s) => s.user?.id);

  const [content, setContent] = useState("");
  const [connState, setConnState] = useState<ConnState>("connecting");
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  const socketRef = useRef<NoteSocket | null>(null);
  const debounceRef = useRef<number | null>(null);
  const lastSentRef = useRef<string>("");

  // Initial fetch
  useEffect(() => {
    let cancelled = false;
    getNote(meetingId)
      .then((n) => {
        if (cancelled) return;
        setContent(n.content);
        lastSentRef.current = n.content;
        setLastSavedAt(n.updated_at);
      })
      .catch(() => { /* noop */ });
    return () => { cancelled = true; };
  }, [meetingId]);

  // WebSocket lifecycle
  useEffect(() => {
    if (!token) return;
    const sock = connectNoteWS(
      meetingId,
      token,
      (msg) => {
        // Server filters out self, but guard anyway.
        if (msg.user_id === currentUserId) return;
        setContent(msg.content);
        lastSentRef.current = msg.content;
        setLastSavedAt(msg.updated_at);
      },
      (state) => setConnState(state === "open" ? "open" : state === "closed" ? "closed" : "closed")
    );
    socketRef.current = sock;
    return () => { sock.close(); socketRef.current = null; };
  }, [meetingId, token, currentUserId]);

  function handleChange(next: string) {
    setContent(next);
    if (readOnly) return;
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => {
      if (next !== lastSentRef.current) {
        socketRef.current?.send(next);
        lastSentRef.current = next;
        setLastSavedAt(new Date().toISOString());
      }
    }, 500);
  }

  const statusLabel =
    connState === "open" ? "Connected"
    : connState === "connecting" ? "Connecting…"
    : "Disconnected";

  const statusIcon =
    connState === "open" ? <Wifi className="h-3 w-3 text-green-600" />
    : connState === "connecting" ? <Loader2 className="h-3 w-3 animate-spin" />
    : <WifiOff className="h-3 w-3 text-destructive" />;

  return (
    <div className="space-y-2">
      <Textarea
        value={content}
        onChange={(e) => handleChange(e.target.value)}
        readOnly={readOnly}
        placeholder={readOnly ? "" : "Take notes during the meeting — others can see your typing in real time."}
        rows={8}
        className="font-mono text-sm resize-y"
      />
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span className="flex items-center gap-1">
          {statusIcon}
          {statusLabel}
        </span>
        {lastSavedAt && (
          <span>Saved {new Date(lastSavedAt).toLocaleTimeString()}</span>
        )}
      </div>
    </div>
  );
}
