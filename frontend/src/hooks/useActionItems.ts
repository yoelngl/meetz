import api from "@/lib/axios";
import type { ActionItem } from "@/types";

export async function listActionItems(meetingId: string): Promise<ActionItem[]> {
  const res = await api.get<ActionItem[]>(`/meetings/${meetingId}/action-items`);
  return res.data;
}

export interface ActionItemInput {
  description: string;
  assignee_id?: string;
  due_date?: string;
  status?: ActionItem["status"];
}

export async function createActionItem(meetingId: string, data: ActionItemInput): Promise<ActionItem> {
  const res = await api.post<ActionItem>(`/meetings/${meetingId}/action-items`, data);
  return res.data;
}

export async function patchActionItem(id: string, patch: Partial<ActionItemInput>): Promise<ActionItem> {
  const res = await api.patch<ActionItem>(`/action-items/${id}`, patch);
  return res.data;
}

export async function deleteActionItem(id: string): Promise<void> {
  await api.delete(`/action-items/${id}`);
}

export async function getMyActionItems(): Promise<ActionItem[]> {
  const res = await api.get<ActionItem[]>("/action-items/mine");
  return res.data;
}
