import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { PlusCircle } from "lucide-react";

import { useMeetings } from "@/hooks/useMeetings";
import { useAuthStore } from "@/store/authStore";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Meeting } from "@/types";

type Filter = "all" | "upcoming" | "past" | "mine";

const statusColors: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  scheduled: "secondary",
  live: "default",
  completed: "outline",
  cancelled: "destructive",
};

function applyFilter(meetings: Meeting[], filter: Filter, userId: string): Meeting[] {
  const now = new Date();
  switch (filter) {
    case "upcoming": return meetings.filter((m) => new Date(m.start_time) >= now && m.status !== "cancelled");
    case "past":     return meetings.filter((m) => new Date(m.end_time) < now || m.status === "completed");
    case "mine":     return meetings.filter((m) => m.organizer_id === userId);
    default:         return meetings;
  }
}

export default function MeetingListPage() {
  const { meetings, loading, error, fetchMeetings } = useMeetings();
  const user = useAuthStore((s) => s.user);
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => { fetchMeetings(); }, [fetchMeetings]);

  const visible = applyFilter(meetings, filter, user?.id ?? "");

  const tabs: { key: Filter; label: string }[] = [
    { key: "all", label: "All" },
    { key: "upcoming", label: "Upcoming" },
    { key: "past", label: "Past" },
    { key: "mine", label: "Organised by me" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Meetings</h1>
        <Button size="sm" asChild>
          <Link to="/meetings/new"><PlusCircle className="mr-2 h-4 w-4" />New meeting</Link>
        </Button>
      </div>

      <div className="flex gap-2 flex-wrap">
        {tabs.map(({ key, label }) => (
          <Button
            key={key}
            size="sm"
            variant={filter === key ? "default" : "outline"}
            onClick={() => setFilter(key)}
          >
            {label}
          </Button>
        ))}
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}
      {loading && <p className="text-sm text-muted-foreground">Loading…</p>}

      {!loading && visible.length === 0 && (
        <p className="text-sm text-muted-foreground py-8 text-center">No meetings match this filter.</p>
      )}

      {!loading && visible.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Title</TableHead>
              <TableHead>Start</TableHead>
              <TableHead>End</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((m) => (
              <TableRow key={m.id} className="cursor-pointer">
                <TableCell>
                  <Link to={`/meetings/${m.id}`} className="font-medium hover:underline">
                    {m.title}
                  </Link>
                </TableCell>
                <TableCell className="text-muted-foreground text-sm">
                  {format(new Date(m.start_time), "MMM d, h:mm a")}
                </TableCell>
                <TableCell className="text-muted-foreground text-sm">
                  {format(new Date(m.end_time), "h:mm a")}
                </TableCell>
                <TableCell>
                  <Badge variant={statusColors[m.status] ?? "outline"}>{m.status}</Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
