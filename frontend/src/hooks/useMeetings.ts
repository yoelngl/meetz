import { useState, useCallback } from "react";
import api from "@/lib/axios";
import type { Meeting, Participant, AgendaItem } from "@/types";

export function useMeetings() {
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchMeetings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<Meeting[]>("/meetings");
      setMeetings(res.data);
    } catch {
      setError("Failed to load meetings.");
    } finally {
      setLoading(false);
    }
  }, []);

  return { meetings, loading, error, fetchMeetings };
}

export async function getMeeting(id: string): Promise<Meeting> {
  const res = await api.get<Meeting>(`/meetings/${id}`);
  return res.data;
}

export interface CreateMeetingInput {
  title: string;
  description?: string;
  room_id?: string;
  start_time: string;
  end_time: string;
}

export async function createMeeting(data: CreateMeetingInput): Promise<Meeting> {
  const res = await api.post<Meeting>("/meetings", data);
  return res.data;
}

export async function cancelMeeting(id: string): Promise<void> {
  await api.post(`/meetings/${id}/cancel`);
}

export async function getParticipants(meetingId: string): Promise<Participant[]> {
  const res = await api.get<Participant[]>(`/meetings/${meetingId}/participants`);
  return res.data;
}

export async function inviteParticipant(meetingId: string, email: string, name?: string): Promise<Participant> {
  const res = await api.post<Participant>(`/meetings/${meetingId}/participants`, { email, name });
  return res.data;
}

export async function setRsvp(meetingId: string, participantId: string, status: "accepted" | "declined" | "pending"): Promise<void> {
  await api.patch(`/meetings/${meetingId}/participants/${participantId}/rsvp`, { rsvp_status: status });
}

export async function getAgenda(meetingId: string): Promise<AgendaItem[]> {
  const res = await api.get<AgendaItem[]>(`/meetings/${meetingId}/agenda`);
  return res.data;
}

export async function addAgendaItem(meetingId: string, item: string, orderIndex: number, durationMinutes?: number): Promise<AgendaItem> {
  const res = await api.post<AgendaItem>(`/meetings/${meetingId}/agenda`, {
    item,
    order_index: orderIndex,
    duration_minutes: durationMinutes,
  });
  return res.data;
}

export async function patchAgendaItem(id: string, patch: Partial<Pick<AgendaItem, "item" | "order_index" | "duration_minutes">>): Promise<AgendaItem> {
  const res = await api.patch<AgendaItem>(`/agenda/${id}`, patch);
  return res.data;
}

export async function deleteAgendaItem(id: string): Promise<void> {
  await api.delete(`/agenda/${id}`);
}
