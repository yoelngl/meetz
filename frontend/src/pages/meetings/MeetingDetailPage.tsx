import { useEffect, useState, useCallback } from "react";
import { useParams } from "react-router-dom";
import { format } from "date-fns";
import { Ban, UserPlus, Clock, MapPin } from "lucide-react";

import {
  getMeeting,
  getParticipants,
  getAgenda,
  cancelMeeting,
  inviteParticipant,
  setRsvp,
  addAgendaItem,
  deleteAgendaItem,
} from "@/hooks/useMeetings";
import { listActionItems } from "@/hooks/useActionItems";
import { useAuthStore } from "@/store/authStore";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import AgendaEditor, { agendaItemsToProps, type DraftAgendaItem } from "@/components/meeting/AgendaEditor";
import ParticipantInvite from "@/components/meeting/ParticipantInvite";
import ActionItemList from "@/components/meeting/ActionItemList";
import NoteEditor from "@/components/meeting/NoteEditor";
import type { Meeting, Participant, AgendaItem, ActionItem } from "@/types";

const statusColors: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  scheduled: "secondary",
  live: "default",
  completed: "outline",
  cancelled: "destructive",
};

const rsvpColors: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  accepted: "default",
  declined: "destructive",
  pending: "outline",
};

export default function MeetingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const user = useAuthStore((s) => s.user);

  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [agendaItems, setAgendaItems] = useState<AgendaItem[]>([]);
  const [actionItems, setActionItems] = useState<ActionItem[]>([]);
  const [pendingEmails, setPendingEmails] = useState<string[]>([]);
  const [draftAgenda, setDraftAgenda] = useState<DraftAgendaItem[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [m, p, a, ai] = await Promise.all([
        getMeeting(id),
        getParticipants(id),
        getAgenda(id),
        listActionItems(id),
      ]);
      setMeeting(m);
      setParticipants(p);
      setAgendaItems(a);
      setActionItems(ai);
      setDraftAgenda(agendaItemsToProps(a));
    } catch {
      setError("Failed to load meeting.");
    }
  }, [id]);

  const reloadActionItems = useCallback(async () => {
    if (!id) return;
    try { setActionItems(await listActionItems(id)); } catch { /* noop */ }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  if (error) return <p className="text-destructive text-sm">{error}</p>;
  if (!meeting) return <p className="text-muted-foreground text-sm">Loading…</p>;

  const isOrganizer = meeting.organizer_id === user?.id;
  const isCancelled = meeting.status === "cancelled";
  const myParticipantRow = participants.find((p) => p.user_id === user?.id);

  async function handleCancel() {
    if (!id || !window.confirm("Cancel this meeting?")) return;
    try { await cancelMeeting(id); await load(); } catch { setError("Failed to cancel."); }
  }

  async function handleSaveAgenda() {
    if (!id) return;
    setSaving(true);
    try {
      await Promise.all(agendaItems.map((a) => deleteAgendaItem(a.id)));
      await Promise.all(
        draftAgenda
          .filter((d) => d.item.trim())
          .map((d, i) => addAgendaItem(id, d.item, i, d.duration_minutes))
      );
      await load();
    } catch { setError("Failed to save agenda."); }
    setSaving(false);
  }

  async function handleInvite() {
    if (!id || pendingEmails.length === 0) return;
    setSaving(true);
    try {
      await Promise.all(pendingEmails.map((e) => inviteParticipant(id, e)));
      setPendingEmails([]);
      await load();
    } catch { setError("Failed to invite participants."); }
    setSaving(false);
  }

  async function handleRsvp(status: "accepted" | "declined") {
    if (!id || !myParticipantRow) return;
    try { await setRsvp(id, myParticipantRow.id, status); await load(); }
    catch { setError("Failed to update RSVP."); }
  }

  return (
    <div className="max-w-2xl space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{meeting.title}</h1>
          <div className="flex flex-wrap items-center gap-3 mt-2 text-sm text-muted-foreground">
            <span className="flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {format(new Date(meeting.start_time), "MMM d, yyyy h:mm a")}
              {" – "}
              {format(new Date(meeting.end_time), "h:mm a")}
            </span>
            {meeting.room_id && (
              <span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{meeting.room_id}</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Badge variant={statusColors[meeting.status] ?? "outline"}>{meeting.status}</Badge>
          {isOrganizer && !isCancelled && (
            <Button variant="destructive" size="sm" onClick={handleCancel}>
              <Ban className="mr-1 h-3 w-3" />Cancel
            </Button>
          )}
        </div>
      </div>

      {meeting.description && (
        <p className="text-muted-foreground text-sm">{meeting.description}</p>
      )}

      {/* RSVP row for participants */}
      {myParticipantRow && !isOrganizer && !isCancelled && (
        <div className="flex items-center gap-3 rounded-lg border p-4">
          <p className="text-sm flex-1">Your RSVP:&nbsp;
            <Badge variant={rsvpColors[myParticipantRow.rsvp_status] ?? "outline"}>
              {myParticipantRow.rsvp_status}
            </Badge>
          </p>
          <Button size="sm" variant="outline" onClick={() => handleRsvp("accepted")}>Accept</Button>
          <Button size="sm" variant="outline" onClick={() => handleRsvp("declined")}>Decline</Button>
        </div>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}

      {/* Participants */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center justify-between">
            Participants ({participants.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            {participants.map((p) => (
              <div key={p.id} className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">{p.name}</p>
                  <p className="text-xs text-muted-foreground">{p.email}</p>
                </div>
                <Badge variant={rsvpColors[p.rsvp_status] ?? "outline"} className="text-xs">
                  {p.rsvp_status}
                </Badge>
              </div>
            ))}
            {participants.length === 0 && (
              <p className="text-sm text-muted-foreground">No participants yet.</p>
            )}
          </div>

          {isOrganizer && !isCancelled && (
            <div className="space-y-2 pt-2 border-t">
              <p className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                <UserPlus className="h-3 w-3" />Invite more
              </p>
              <ParticipantInvite emails={pendingEmails} onChange={setPendingEmails} />
              {pendingEmails.length > 0 && (
                <Button size="sm" onClick={handleInvite} disabled={saving}>
                  {saving ? "Inviting…" : "Send invites"}
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Notes */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Notes</CardTitle>
        </CardHeader>
        <CardContent>
          <NoteEditor meetingId={id ?? ""} readOnly={isCancelled} />
        </CardContent>
      </Card>

      {/* Agenda */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Agenda</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <AgendaEditor
            items={draftAgenda}
            onChange={setDraftAgenda}
            readOnly={!isOrganizer || isCancelled}
          />
          {isOrganizer && !isCancelled && (
            <Button size="sm" onClick={handleSaveAgenda} disabled={saving}>
              {saving ? "Saving…" : "Save agenda"}
            </Button>
          )}
        </CardContent>
      </Card>

      {/* Action items */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Action items</CardTitle>
        </CardHeader>
        <CardContent>
          <ActionItemList
            meetingId={id ?? ""}
            items={actionItems}
            participants={participants}
            canEdit={!isCancelled && (isOrganizer || !!myParticipantRow)}
            isOrganizer={isOrganizer}
            currentUserId={user?.id ?? ""}
            onChange={reloadActionItems}
          />
        </CardContent>
      </Card>
    </div>
  );
}
