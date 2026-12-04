import { Clock } from "lucide-react";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { api } from "@/lib/api";

/** When the next automatic fetch runs. The times (6 AM, 12 PM, 8 PM) are fixed on the server. */
export function ScheduleCard() {
  const [next, setNext] = useState<string | null>(null);
  useEffect(() => {
    api<{ next_run_at: string }>("/fetch-schedule").then((s) => setNext(s.next_run_at)).catch(() => setNext(null));
  }, []);

  if (!next) return null;
  const at = new Date(next);
  const time = at.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const day = at.toDateString() === new Date().toDateString() ? "today" : "tomorrow";

  return (
    <Card className="flex items-center gap-3 p-5">
      <span className="grid size-10 place-items-center rounded-xl bg-soft text-brand"><Clock className="size-5" /></span>
      <p className="text-sm font-semibold">Next scheduled fetch at {time} {day}</p>
    </Card>
  );
}
