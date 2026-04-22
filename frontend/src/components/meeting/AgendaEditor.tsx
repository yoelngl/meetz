import { Plus, Trash2, GripVertical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AgendaItem } from "@/types";

export interface DraftAgendaItem {
  id?: string;
  item: string;
  order_index: number;
  duration_minutes?: number;
}

interface Props {
  items: DraftAgendaItem[];
  onChange: (items: DraftAgendaItem[]) => void;
  readOnly?: boolean;
}

export default function AgendaEditor({ items, onChange, readOnly = false }: Props) {
  function addRow() {
    onChange([...items, { item: "", order_index: items.length, duration_minutes: undefined }]);
  }

  function removeRow(idx: number) {
    onChange(items.filter((_, i) => i !== idx).map((it, i) => ({ ...it, order_index: i })));
  }

  function updateRow(idx: number, patch: Partial<DraftAgendaItem>) {
    onChange(items.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }

  return (
    <div className="space-y-2">
      {items.map((row, idx) => (
        <div key={idx} className="flex items-center gap-2">
          <GripVertical className="h-4 w-4 text-muted-foreground shrink-0" />
          <Input
            placeholder={`Item ${idx + 1}`}
            value={row.item}
            readOnly={readOnly}
            onChange={(e) => updateRow(idx, { item: e.target.value })}
            className="flex-1"
          />
          <Input
            type="number"
            min={0}
            max={1440}
            placeholder="min"
            value={row.duration_minutes ?? ""}
            readOnly={readOnly}
            onChange={(e) => updateRow(idx, { duration_minutes: e.target.value ? Number(e.target.value) : undefined })}
            className="w-20"
          />
          {!readOnly && (
            <Button type="button" variant="ghost" size="icon" onClick={() => removeRow(idx)}>
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      ))}
      {!readOnly && (
        <Button type="button" variant="outline" size="sm" onClick={addRow}>
          <Plus className="mr-2 h-4 w-4" />
          Add item
        </Button>
      )}
    </div>
  );
}

export function agendaItemsToProps(items: AgendaItem[]): DraftAgendaItem[] {
  return items.map((a) => ({
    id: a.id,
    item: a.item,
    order_index: a.order_index,
    duration_minutes: a.duration_minutes,
  }));
}
