import { useState } from "react";
import { DOMAINS } from "@/lib/domains";
import { cn } from "@/lib/utils";

export function CompanyLogo({ name, className }: { name: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  const domain = DOMAINS[name];
  return (
    <span aria-hidden="true" className={cn("grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl border bg-white font-bold text-neutral-600", className)}>
      {domain && !failed ? (
        <img className="size-3/5" src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`} alt="" loading="lazy" onError={() => setFailed(true)} />
      ) : (
        name[0] || "?"
      )}
    </span>
  );
}

/** A stable hue per company, for tinted surfaces (use with the bg-tint utility). */
export function companyHue(name: string) {
  let hue = 0;
  for (const letter of name) hue = (hue * 31 + letter.charCodeAt(0)) % 360;
  return { "--hue": hue } as React.CSSProperties;
}
