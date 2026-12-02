import { ArrowUpRight, Check, MapPin, Sparkles, Star, X } from "lucide-react";
import { motion } from "motion/react";
import { CompanyLogo, companyHue } from "@/components/company-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "@/lib/router";
import type { Job } from "@/lib/types";
import { cn } from "@/lib/utils";

const APPLIED = ["applied", "assessment", "interviewing", "offer"];

function Experience({ job }: { job: Job }) {
  if (job.experience_min_years == null) return null;
  const min = Number(job.experience_min_years);
  const max = job.experience_max_years == null ? null : Number(job.experience_max_years);
  return <Badge>{max != null && max !== min ? `${min}–${max} yrs` : `${min}+ yrs`}</Badge>;
}

function Fresher({ job }: { job: Job }) {
  const reason = job.fresher_reason ?? undefined;
  if (job.is_fresher_role === true) return <Badge tone="success" title={reason}>Fresher</Badge>;
  if (job.is_fresher_role === false) return <Badge tone="danger" title={reason}>Not fresher</Badge>;
  return <Badge title="Classification unavailable or unclear">Fresher?</Badge>;
}

export function JobCard({ job, index, onStatus }: { job: Job; index: number; onStatus: (id: number, status: string) => void }) {
  const key = job.status.key;
  const interested = key === "interested";
  const applied = APPLIED.includes(key);
  const dismissed = key === "not_interested";
  const set = (status: string, active: boolean) => onStatus(job.id, active ? "new" : status);

  return (
    <motion.article
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: Math.min(index, 11) * 0.035 }}
      className="group flex flex-col rounded-3xl border bg-card p-2 transition-shadow duration-300 hover:shadow-xl hover:shadow-black/10"
    >
      <div style={companyHue(job.company.name)} className="bg-tint relative grid h-32 place-items-center overflow-hidden rounded-2xl">
        <CompanyLogo name={job.company.name} className="size-16 rounded-2xl text-2xl shadow-lg shadow-black/10 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3" />
        <div className="absolute left-3 top-3 flex gap-1.5">
          {job.is_new && <span className="rounded-full bg-primary px-2.5 py-0.5 text-xs font-bold text-primary-foreground">New</span>}
          {key !== "new" && <span className="rounded-full bg-card px-2.5 py-0.5 text-xs font-bold">{job.status.label}</span>}
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-pressed={dismissed}
          aria-label="Not interested"
          title="Not interested"
          className={cn("absolute right-2 top-2 bg-card/70 backdrop-blur hover:bg-card dark:hover:bg-card", dismissed && "bg-destructive text-white hover:bg-destructive hover:text-white dark:hover:bg-destructive")}
          onClick={() => set("not_interested", dismissed)}
        >
          <X />
        </Button>
      </div>

      <div className="flex flex-1 flex-col gap-3 px-3 pb-2 pt-3.5">
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-muted-foreground">{job.company.name}</p>
          <a href={job.apply_url || "#"} target="_blank" rel="noopener" className="mt-0.5 line-clamp-2 text-[17px] font-bold leading-snug tracking-tight hover:text-brand" title={job.title}>
            {job.title}
          </a>
          <p className="mt-1.5 flex items-center gap-1 text-[13px] text-muted-foreground">
            <MapPin className="size-3.5 shrink-0" />
            <span className="truncate">{job.location_text || "India"}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {/\b(intern|internship)\b/i.test(job.title) && <Badge tone="info">Internship</Badge>}
          <Fresher job={job} />
          <Experience job={job} />
        </div>
        <p className="mt-auto text-xs text-muted-foreground">Found {new Date(job.first_seen_at).toLocaleDateString()}</p>
        {applied && (
          <Button asChild variant="outline" size="sm" className="border-brand/30 text-brand hover:bg-soft hover:text-brand">
            <Link href={`/nova?job=${job.id}`}><Sparkles />Prepare with Nova</Link>
          </Button>
        )}
        <div className="flex gap-1.5">
          <Button variant="secondary" size="sm" aria-pressed={interested} className={cn("flex-1", interested && "bg-warning text-white hover:bg-warning/90")} onClick={() => set("interested", interested)}>
            <Star className={cn(interested && "fill-current")} />
            Interested
          </Button>
          <Button variant="secondary" size="sm" aria-pressed={applied} className={cn("flex-1", applied && "bg-success text-white hover:bg-success/90")} onClick={() => set("applied", applied)}>
            <Check />
            Applied
          </Button>
          <Button asChild size="icon-sm">
            <a href={job.apply_url || "#"} target="_blank" rel="noopener" aria-label={`Open ${job.title}`} title="Open listing">
              <ArrowUpRight />
            </a>
          </Button>
        </div>
      </div>
    </motion.article>
  );
}
