import { useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Calendar, dateFnsLocalizer, type View } from "react-big-calendar";
import { format, parse, startOfWeek, getDay } from "date-fns";
import { enUS } from "date-fns/locale/en-US";
import "react-big-calendar/lib/css/react-big-calendar.css";

import { useMeetings } from "@/hooks/useMeetings";
import type { Meeting } from "@/types";

const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek: () => startOfWeek(new Date(), { weekStartsOn: 1 }),
  getDay,
  locales: { "en-US": enUS },
});

interface CalEvent {
  id: string;
  title: string;
  start: Date;
  end: Date;
  resource: Meeting;
}

const statusTint: Record<Meeting["status"], string> = {
  scheduled: "#6366f1",
  live: "#16a34a",
  completed: "#64748b",
  cancelled: "#dc2626",
};

export default function CalendarPage() {
  const navigate = useNavigate();
  const { meetings, loading, fetchMeetings } = useMeetings();

  useEffect(() => { fetchMeetings(); }, [fetchMeetings]);

  const events = useMemo<CalEvent[]>(
    () => meetings.map((m) => ({
      id: m.id,
      title: m.title,
      start: new Date(m.start_time),
      end: new Date(m.end_time),
      resource: m,
    })),
    [meetings]
  );

  function eventStyleGetter(ev: CalEvent) {
    return {
      style: {
        backgroundColor: statusTint[ev.resource.status],
        borderRadius: 4,
        color: "white",
        border: "none",
        opacity: ev.resource.status === "cancelled" ? 0.6 : 1,
      },
    };
  }

  const views: View[] = ["month", "week", "day", "agenda"];

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Calendar</h1>
      {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
      <div style={{ height: "calc(100vh - 180px)" }}>
        <Calendar
          localizer={localizer}
          events={events}
          startAccessor="start"
          endAccessor="end"
          views={views}
          defaultView="week"
          eventPropGetter={eventStyleGetter}
          onSelectEvent={(ev) => navigate(`/meetings/${(ev as CalEvent).id}`)}
          popup
        />
      </div>
    </div>
  );
}
