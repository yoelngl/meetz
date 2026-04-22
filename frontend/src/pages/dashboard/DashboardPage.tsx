import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { format, isToday } from "date-fns";
import { CalendarDays, ArrowRight, ListChecks } from "lucide-react";

import { useMeetings } from "@/hooks/useMeetings";
import { getMyActionItems } from "@/hooks/useActionItems";
import { useAuthStore } from "@/store/authStore";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ActionItem } from "@/types";

const statusColors: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  scheduled: "secondary",
  live: "default",
  completed: "outline",
  cancelled: "destructive",
};

const aiStatusColors: Record<ActionItem["status"], "default" | "secondary" | "outline"> = {
  open: "secondary",
  in_progress: "default",
  done: "outline",
};

export default function DashboardPage() {
  const { meetings, loading, fetchMeetings } = useMeetings();
  const user = useAuthStore((s) => s.user);
  const [actionItems, setActionItems] = useState<ActionItem[]>([]);

  useEffect(() => { fetchMeetings(); }, [fetchMeetings]);
  useEffect(() => {
    getMyActionItems().then(setActionItems).catch(() => { /* noop */ });
  }, []);

  const todaysMeetings = meetings.filter((m) => isToday(new Date(m.start_time)));
  const upcomingMeetings = meetings
    .filter((m) => new Date(m.start_time) > new Date() && !isToday(new Date(m.start_time)))
    .slice(0, 5);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Good day, {user?.name ?? "there"}!</h1>
        <p className="text-muted-foreground text-sm mt-1">{format(new Date(), "EEEE, MMMM d, yyyy")}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Today</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{todaysMeetings.length}</p>
            <p className="text-xs text-muted-foreground mt-1">meeting{todaysMeetings.length !== 1 ? "s" : ""} scheduled</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Upcoming</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{upcomingMeetings.length}</p>
            <p className="text-xs text-muted-foreground mt-1">meeting{upcomingMeetings.length !== 1 ? "s" : ""} this week</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{meetings.length}</p>
            <p className="text-xs text-muted-foreground mt-1">meetings in your workspace</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Open action items</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{actionItems.length}</p>
            <p className="text-xs text-muted-foreground mt-1">assigned to you</p>
          </CardContent>
        </Card>
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <CalendarDays className="h-4 w-4" />
          Today&apos;s meetings
        </h2>
        <Button variant="ghost" size="sm" asChild>
          <Link to="/meetings">All meetings <ArrowRight className="ml-1 h-3 w-3" /></Link>
        </Button>
      </div>

      {loading && <p className="text-sm text-muted-foreground">Loading…</p>}

      {!loading && todaysMeetings.length === 0 && (
        <div className="rounded-lg border border-dashed p-8 text-center">
          <p className="text-muted-foreground text-sm">No meetings today. Enjoy the calm!</p>
          <Button className="mt-4" size="sm" asChild>
            <Link to="/meetings/new">Schedule one</Link>
          </Button>
        </div>
      )}

      {!loading && todaysMeetings.length > 0 && (
        <div className="space-y-2">
          {todaysMeetings.map((m) => (
            <Link key={m.id} to={`/meetings/${m.id}`}>
              <div className="flex items-center justify-between rounded-lg border bg-card p-4 hover:bg-muted/50 transition-colors">
                <div>
                  <p className="font-medium">{m.title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {format(new Date(m.start_time), "h:mm a")} – {format(new Date(m.end_time), "h:mm a")}
                  </p>
                </div>
                <Badge variant={statusColors[m.status] ?? "outline"}>{m.status}</Badge>
              </div>
            </Link>
          ))}
        </div>
      )}

      {actionItems.length > 0 && (
        <>
          <h2 className="text-lg font-semibold flex items-center gap-2 pt-2">
            <ListChecks className="h-4 w-4" />
            My action items
          </h2>
          <div className="space-y-2">
            {actionItems.slice(0, 5).map((ai) => (
              <Link key={ai.id} to={`/meetings/${ai.meeting_id}`}>
                <div className="flex items-center justify-between rounded-lg border bg-card p-4 hover:bg-muted/50 transition-colors">
                  <div className="min-w-0">
                    <p className="font-medium truncate">{ai.description}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {ai.meeting_title}
                      {ai.due_date ? ` · due ${ai.due_date}` : ""}
                    </p>
                  </div>
                  <Badge variant={aiStatusColors[ai.status]} className="shrink-0 ml-3">
                    {ai.status.replace("_", " ")}
                  </Badge>
                </div>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
