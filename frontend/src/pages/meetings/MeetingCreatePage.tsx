import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";

import { createMeeting, inviteParticipant, addAgendaItem } from "@/hooks/useMeetings";
import { useRooms } from "@/hooks/useRooms";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import AgendaEditor, { type DraftAgendaItem } from "@/components/meeting/AgendaEditor";
import ParticipantInvite from "@/components/meeting/ParticipantInvite";

const schema = z.object({
  title: z.string().min(1, "Title is required").max(300),
  description: z.string().optional(),
  room_id: z.string().optional(),
  start_time: z.string().min(1, "Start time is required"),
  end_time: z.string().min(1, "End time is required"),
}).refine((d) => d.end_time > d.start_time, {
  message: "End time must be after start time",
  path: ["end_time"],
});

type FormData = z.infer<typeof schema>;

function toISO(localDatetime: string) {
  return new Date(localDatetime).toISOString();
}

export default function MeetingCreatePage() {
  const navigate = useNavigate();
  const { rooms } = useRooms();
  const [emails, setEmails] = useState<string[]>([]);
  const [agendaItems, setAgendaItems] = useState<DraftAgendaItem[]>([]);
  const [serverError, setServerError] = useState("");

  const defaultStart = format(new Date(Date.now() + 60 * 60 * 1000), "yyyy-MM-dd'T'HH:mm");
  const defaultEnd = format(new Date(Date.now() + 2 * 60 * 60 * 1000), "yyyy-MM-dd'T'HH:mm");

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { start_time: defaultStart, end_time: defaultEnd },
  });

  async function onSubmit(data: FormData) {
    setServerError("");
    try {
      const meeting = await createMeeting({
        title: data.title,
        description: data.description || undefined,
        room_id: data.room_id || undefined,
        start_time: toISO(data.start_time),
        end_time: toISO(data.end_time),
      });

      await Promise.all(emails.map((email) => inviteParticipant(meeting.id, email)));
      await Promise.all(
        agendaItems
          .filter((a) => a.item.trim())
          .map((a, i) => addAgendaItem(meeting.id, a.item, i, a.duration_minutes))
      );

      navigate(`/meetings/${meeting.id}`);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setServerError(msg ?? "Failed to create meeting. Please try again.");
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Schedule a meeting</h1>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        {serverError && <p className="text-sm text-destructive">{serverError}</p>}

        <Card>
          <CardHeader><CardTitle className="text-base">Details</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="title">Title</Label>
              <Input id="title" placeholder="Weekly sync" {...register("title")} />
              {errors.title && <p className="text-xs text-destructive">{errors.title.message}</p>}
            </div>

            <div className="space-y-1">
              <Label htmlFor="description">Description</Label>
              <Textarea id="description" rows={3} placeholder="What's this meeting about?" {...register("description")} />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label htmlFor="start_time">Start</Label>
                <Input id="start_time" type="datetime-local" {...register("start_time")} />
                {errors.start_time && <p className="text-xs text-destructive">{errors.start_time.message}</p>}
              </div>
              <div className="space-y-1">
                <Label htmlFor="end_time">End</Label>
                <Input id="end_time" type="datetime-local" {...register("end_time")} />
                {errors.end_time && <p className="text-xs text-destructive">{errors.end_time.message}</p>}
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="room_id">Room (optional)</Label>
              <select
                id="room_id"
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                {...register("room_id")}
              >
                <option value="">— No room —</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                    {r.location ? ` · ${r.location}` : ""}
                    {r.capacity ? ` · ${r.capacity} seats` : ""}
                    {r.is_virtual ? " · virtual" : ""}
                  </option>
                ))}
              </select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Participants</CardTitle></CardHeader>
          <CardContent>
            <ParticipantInvite emails={emails} onChange={setEmails} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Agenda</CardTitle></CardHeader>
          <CardContent>
            <AgendaEditor items={agendaItems} onChange={setAgendaItems} />
          </CardContent>
        </Card>

        <div className="flex gap-3">
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Creating…" : "Create meeting"}
          </Button>
          <Button type="button" variant="outline" onClick={() => navigate(-1)}>Cancel</Button>
        </div>
      </form>
    </div>
  );
}
