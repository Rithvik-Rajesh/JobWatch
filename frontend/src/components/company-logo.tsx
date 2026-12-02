import { useState } from "react";
import { DOMAINS } from "@/lib/domains";
import { cn } from "@/lib/utils";

export function CompanyLogo({ name, className }: { name: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  const domain = DOMAINS[name];
  return (
    <span aria-hidden="true" className={cn("grid size-11 shrink-0 place-items-center overflow-hidden rounded-lg border bg-card font-bold text-muted-foreground", className)}>
      {domain && !failed ? (
        <img className="size-3/5" src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`} alt="" loading="lazy" onError={() => setFailed(true)} />
      ) : (
        name[0] || "?"
      )}
    </span>
  );
}
