import { useCallback, useEffect, useState } from "react";
import api from "@/lib/axios";
import type { Room } from "@/types";

export function useRooms() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<Room[]>("/rooms");
      setRooms(res.data);
    } catch {
      setError("Failed to load rooms.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  return { rooms, loading, error, refresh };
}

export interface RoomInput {
  name: string;
  location?: string;
  capacity?: number;
  equipment?: string[];
  is_virtual?: boolean;
}

export async function createRoom(data: RoomInput): Promise<Room> {
  const res = await api.post<Room>("/rooms", data);
  return res.data;
}

export async function patchRoom(id: string, patch: Partial<RoomInput>): Promise<Room> {
  const res = await api.patch<Room>(`/rooms/${id}`, patch);
  return res.data;
}

export async function deleteRoom(id: string): Promise<void> {
  await api.delete(`/rooms/${id}`);
}
