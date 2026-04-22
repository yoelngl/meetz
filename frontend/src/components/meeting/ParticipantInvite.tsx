import { useState, KeyboardEvent } from "react";
import { X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface Props {
  emails: string[];
  onChange: (emails: string[]) => void;
}

function isValidEmail(v: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

export default function ParticipantInvite({ emails, onChange }: Props) {
  const [input, setInput] = useState("");
  const [error, setError] = useState("");

  function commit() {
    const trimmed = input.trim().toLowerCase();
    if (!trimmed) return;
    if (!isValidEmail(trimmed)) { setError("Invalid email address"); return; }
    if (emails.includes(trimmed)) { setError("Already added"); return; }
    onChange([...emails, trimmed]);
    setInput("");
    setError("");
  }

  function remove(email: string) {
    onChange(emails.filter((e) => e !== email));
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      commit();
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input
          type="email"
          placeholder="name@company.com — press Enter to add"
          value={input}
          onChange={(e) => { setInput(e.target.value); setError(""); }}
          onKeyDown={onKeyDown}
          className="flex-1"
        />
        <Button type="button" variant="outline" onClick={commit}>Add</Button>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
      {emails.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {emails.map((e) => (
            <Badge key={e} variant="secondary" className="gap-1 pr-1">
              {e}
              <button type="button" onClick={() => remove(e)} className="hover:text-destructive">
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}
