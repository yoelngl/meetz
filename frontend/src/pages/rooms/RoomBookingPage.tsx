import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Trash2, MapPin, Users, Video, Pencil, X } from "lucide-react";

import { useRooms, createRoom, patchRoom, deleteRoom, type RoomInput } from "@/hooks/useRooms";
import { useAuthStore } from "@/store/authStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Room } from "@/types";

interface RoomFormProps {
  initial?: Room;
  onSave: (data: RoomInput) => Promise<void>;
  onClose: () => void;
}

function RoomForm({ initial, onSave, onClose }: RoomFormProps) {
  const [name, setName] = useState(initial?.name ?? "");
  const [location, setLocation] = useState(initial?.location ?? "");
  const [capacity, setCapacity] = useState(initial?.capacity?.toString() ?? "");
  const [equipmentStr, setEquipmentStr] = useState(initial?.equipment?.join(", ") ?? "");
  const [isVirtual, setIsVirtual] = useState(initial?.is_virtual ?? false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) { setError("Name is required"); return; }
    setSaving(true);
    setError("");
    try {
      await onSave({
        name: name.trim(),
        location: location.trim() || undefined,
        capacity: capacity ? Number(capacity) : undefined,
        equipment: equipmentStr.split(",").map((s) => s.trim()).filter(Boolean),
        is_virtual: isVirtual,
      });
      onClose();
    } catch {
      setError("Save failed.");
    }
    setSaving(false);
  }

  return (
    <Card className="border-primary">
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base">{initial ? "Edit room" : "New room"}</CardTitle>
        <Button type="button" size="icon" variant="ghost" onClick={onClose}><X className="h-4 w-4" /></Button>
      </CardHeader>
      <form onSubmit={submit}>
        <CardContent className="space-y-3">
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="space-y-1">
            <Label htmlFor="name">Name</Label>
            <Input id="name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="location">Location</Label>
              <Input id="location" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Floor 3, building A" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="capacity">Capacity</Label>
              <Input id="capacity" type="number" min={1} value={capacity} onChange={(e) => setCapacity(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="equipment">Equipment (comma-separated)</Label>
            <Input id="equipment" value={equipmentStr} onChange={(e) => setEquipmentStr(e.target.value)} placeholder="whiteboard, projector, mic" />
          </div>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={isVirtual} onChange={(e) => setIsVirtual(e.target.checked)} className="h-4 w-4" />
            Virtual room
          </label>
          <div className="flex gap-2 pt-2">
            <Button type="submit" size="sm" disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
            <Button type="button" size="sm" variant="outline" onClick={onClose}>Cancel</Button>
          </div>
        </CardContent>
      </form>
    </Card>
  );
}

export default function RoomBookingPage() {
  const { rooms, loading, error, refresh } = useRooms();
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === "admin";

  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Room | null>(null);

  async function handleDelete(r: Room) {
    if (!window.confirm(`Delete room "${r.name}"?`)) return;
    try { await deleteRoom(r.id); await refresh(); } catch { /* noop */ }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Rooms</h1>
        {isAdmin && !adding && !editing && (
          <Button size="sm" onClick={() => setAdding(true)}>
            <Plus className="mr-1 h-4 w-4" />Add room
          </Button>
        )}
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      {adding && (
        <RoomForm
          onSave={async (d) => { await createRoom(d); await refresh(); }}
          onClose={() => setAdding(false)}
        />
      )}

      {editing && (
        <RoomForm
          initial={editing}
          onSave={async (d) => { await patchRoom(editing.id, d); await refresh(); }}
          onClose={() => setEditing(null)}
        />
      )}

      {loading && <p className="text-sm text-muted-foreground">Loading…</p>}

      {!loading && rooms.length === 0 && !adding && (
        <div className="rounded-lg border border-dashed p-8 text-center">
          <p className="text-sm text-muted-foreground">No rooms yet.</p>
          {isAdmin && (
            <Button className="mt-4" size="sm" onClick={() => setAdding(true)}>Add your first room</Button>
          )}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {rooms.map((r) => (
          <Card key={r.id}>
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between gap-2">
                <CardTitle className="text-base">{r.name}</CardTitle>
                {r.is_virtual && <Badge variant="outline" className="gap-1"><Video className="h-3 w-3" />Virtual</Badge>}
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {r.location && (
                <p className="flex items-center gap-2 text-muted-foreground">
                  <MapPin className="h-3 w-3" />{r.location}
                </p>
              )}
              {r.capacity && (
                <p className="flex items-center gap-2 text-muted-foreground">
                  <Users className="h-3 w-3" />{r.capacity} seats
                </p>
              )}
              {r.equipment.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {r.equipment.map((e) => (
                    <Badge key={e} variant="secondary" className="text-xs">{e}</Badge>
                  ))}
                </div>
              )}
              <div className="flex gap-2 pt-2">
                <Button size="sm" variant="outline" asChild>
                  <Link to={`/meetings/new?room=${r.id}`}>Book</Link>
                </Button>
                {isAdmin && (
                  <>
                    <Button size="sm" variant="ghost" onClick={() => setEditing(r)}>
                      <Pencil className="h-3 w-3" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => handleDelete(r)}>
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
