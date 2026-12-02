import { Check, Star, X } from "lucide-react";
import { CompanyLogo } from "@/components/company-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Job } from "@/lib/types";
import { cn } from "@/lib/utils";

const APPLIED = ["applied", "assessment", "interviewing", "offer"];

function Experience({ job }: { job: Job }) {
  if (job.experience_min_years == null) return null;
  const min = Number(job.experience_min_years);
  const max = job.experience_max_years == null ? null : Number(job.experience_max_years);
  return <Badge tone="success">{max != null && max !== min ? `${min}–${max} yrs` : `${min}+ yrs`}</Badge>;
}

function Fresher({ job }: { job: Job }) {
  const reason = job.fresher_reason ?? undefined;
  if (job.is_fresher_role === true) return <Badge tone="info" title={reason}>Fresher</Badge>;
  if (job.is_fresher_role === false) return <Badge tone="danger" title={reason}>Not fresher</Badge>;
  return <Badge title="Classification unavailable or unclear">Fresher?</Badge>;
}

export function JobCard({ job, onStatus }: { job: Job; onStatus: (id: number, status: string) => void }) {
  const key = job.status.key;
  const actions = [
    { status: "interested", label: "Interested", icon: Star, active: key === "interested", on: "bg-warning text-white hover:bg-warning/90" },
    { status: "applied", label: "Applied", icon: Check, active: APPLIED.includes(key), on: "bg-success text-white hover:bg-success/90" },
    { status: "not_interested", label: "Not interested", icon: X, active: key === "not_interested", on: "bg-destructive text-white hover:bg-destructive/90", iconOnly: true },
  ];
  return (
    <Card className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3 p-4 transition-colors hover:border-primary/40 md:grid-cols-[auto_minmax(0,1fr)_auto]">
      <CompanyLogo name={job.company.name} />
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <a href={job.apply_url || "#"} target="_blank" rel="noopener" className="text-[15px] font-semibold hover:text-primary hover:underline">
            {job.title}
          </a>
          {job.is_new && <Badge tone="info">New</Badge>}
        </div>
        <p className="mt-0.5 text-[13px] text-muted-foreground">
          <span className="font-medium text-foreground">{job.company.name}</span> · {job.location_text || "India"} · found{" "}
          {new Date(job.first_seen_at).toLocaleDateString()}
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {/\b(intern|internship)\b/i.test(job.title) && <Badge tone="info">Internship</Badge>}
          <Experience job={job} />
          <Fresher job={job} />
          {key !== "new" && <Badge>{job.status.label}</Badge>}
        </div>
      </div>
      <div className="col-span-full flex gap-1.5 md:col-span-1">
        {actions.map(({ status, label, icon: Icon, active, on, iconOnly }) => (
          <Button
            key={status}
            variant="outline"
            size={iconOnly ? "icon-sm" : "sm"}
            aria-pressed={active}
            aria-label={label}
            title={label}
            className={cn(active && cn("border-transparent", on, "hover:text-white dark:border-transparent"), active && status === "interested" && "dark:bg-warning", active && status === "applied" && "dark:bg-success", active && status === "not_interested" && "dark:bg-destructive")}
            onClick={() => onStatus(job.id, active ? "new" : status)}
          >
            <Icon />
            {!iconOnly && label}
          </Button>
        ))}
      </div>
    </Card>
  );
}
