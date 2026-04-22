import { useState } from "react";
import { CheckSquare, Square, Trash2, Plus, Loader2 } from "lucide-react";

import {
  createActionItem,
  patchActionItem,
  deleteActionItem,
} from "@/hooks/useActionItems";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { ActionItem, Participant } from "@/types";

interface Props {
  meetingId: string;
  items: ActionItem[];
  participants: Participant[];
  canEdit: boolean;
  isOrganizer: boolean;
  currentUserId: string;
  onChange: () => Promise<void> | void;
}

const statusLabel: Record<ActionItem["status"], string> = {
  open: "Open",
  in_progress: "In progress",
  done: "Done",
};

const statusBadge: Record<ActionItem["status"], "default" | "secondary" | "outline"> = {
  open: "secondary",
  in_progress: "default",
  done: "outline",
};

function nextStatus(s: ActionItem["status"]): ActionItem["status"] {
  if (s === "open") return "in_progress";
  if (s === "in_progress") return "done";
  return "open";
}

export default function ActionItemList({
  meetingId,
  items,
  participants,
  canEdit,
  isOrganizer,
  currentUserId,
  onChange,
}: Props) {
  const [adding, setAdding] = useState(false);
  const [newDesc, setNewDesc] = useState("");
  const [newAssignee, setNewAssignee] = useState("");
  const [newDue, setNewDue] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  async function submitNew() {
    if (!newDesc.trim()) return;
    setBusyId("new");
    try {
      await createActionItem(meetingId, {
        description: newDesc.trim(),
        assignee_id: newAssignee || undefined,
        due_date: newDue || undefined,
      });
      setNewDesc("");
      setNewAssignee("");
      setNewDue("");
      setAdding(false);
      await onChange();
    } finally { setBusyId(null); }
  }

  async function toggleStatus(item: ActionItem) {
    setBusyId(item.id);
    try {
      await patchActionItem(item.id, { status: nextStatus(item.status) });
      await onChange();
    } finally { setBusyId(null); }
  }

  async function handleDelete(id: string) {
    if (!window.confirm("Delete this action item?")) return;
    setBusyId(id);
    try { await deleteActionItem(id); await onChange(); }
    finally { setBusyId(null); }
  }

  return (
    <div className="space-y-2">
      {items.length === 0 && !adding && (
        <p className="text-sm text-muted-foreground">No action items yet.</p>
      )}

      {items.map((item) => {
        const mine = item.assignee_id === currentUserId;
        const canToggle = canEdit && (isOrganizer || mine);
        const canDel = canEdit && isOrganizer;
        const done = item.status === "done";

        return (
          <div
            key={item.id}
            className={cn(
              "flex items-start gap-2 rounded-md border p-3",
              done && "opacity-60"
            )}
          >
            <Button
              size="icon"
              variant="ghost"
              className="h-6 w-6 shrink-0 mt-0.5"
              disabled={!canToggle || busyId === item.id}
              onClick={() => toggleStatus(item)}
            >
              {busyId === item.id ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : done ? (
                <CheckSquare className="h-4 w-4" />
              ) : (
                <Square className="h-4 w-4" />
              )}
            </Button>

            <div className="flex-1 min-w-0">
              <p className={cn("text-sm", done && "line-through")}>{item.description}</p>
              <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-muted-foreground">
                <Badge variant={statusBadge[item.status]} className="text-xs">{statusLabel[item.status]}</Badge>
                {item.assignee_name && <span>· {item.assignee_name}</span>}
                {item.due_date && <span>· due {item.due_date}</span>}
              </div>
            </div>

            {canDel && (
              <Button
                size="icon"
                variant="ghost"
                className="h-6 w-6 shrink-0"
                disabled={busyId === item.id}
                onClick={() => handleDelete(item.id)}
              >
                <Trash2 className="h-3 w-3" />
              </Button>
            )}
          </div>
        );
      })}

      {canEdit && (
        adding ? (
          <div className="space-y-2 rounded-md border p-3">
            <Input
              placeholder="What needs to happen?"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              autoFocus
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                className="flex h-9 rounded-md border border-input bg-transparent px-3 text-sm"
                value={newAssignee}
                onChange={(e) => setNewAssignee(e.target.value)}
              >
                <option value="">— No assignee —</option>
                {participants.map((p) => (
                  <option key={p.user_id} value={p.user_id}>{p.name}</option>
                ))}
              </select>
              <Input type="date" value={newDue} onChange={(e) => setNewDue(e.target.value)} />
            </div>
            <div className="flex gap-2">
              <Button size="sm" onClick={submitNew} disabled={!newDesc.trim() || busyId === "new"}>
                {busyId === "new" ? "Adding…" : "Add"}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setAdding(false)}>Cancel</Button>
            </div>
          </div>
        ) : (
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
            <Plus className="mr-1 h-4 w-4" />Add action item
          </Button>
        )
      )}
    </div>
  );
}
