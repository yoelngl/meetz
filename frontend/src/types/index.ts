export interface User {
  id: string;
  name: string;
  email: string;
  role: "admin" | "organizer" | "member";
  department?: string;
  avatar_url?: string;
  created_at: string;
}

export interface Meeting {
  id: string;
  title: string;
  description?: string;
  organizer_id: string;
  room_id?: string;
  start_time: string;
  end_time: string;
  status: "scheduled" | "live" | "completed" | "cancelled";
  created_at: string;
}

export interface Participant {
  id: string;
  meeting_id: string;
  user_id: string;
  name: string;
  email: string;
  rsvp_status: "pending" | "accepted" | "declined";
  attended: boolean;
}

export interface AgendaItem {
  id: string;
  meeting_id: string;
  item: string;
  order_index: number;
  duration_minutes?: number;
}

export interface ActionItem {
  id: string;
  meeting_id: string;
  assignee_id?: string;
  description: string;
  due_date?: string;
  status: "open" | "in_progress" | "done";
}
