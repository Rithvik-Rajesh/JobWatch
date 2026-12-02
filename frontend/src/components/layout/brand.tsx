import { BriefcaseBusiness } from "lucide-react";

export function Brand() {
  return (
    <a href="/" className="flex items-center gap-2 text-base font-bold tracking-tight">
      <span className="grid size-7 place-items-center rounded-lg bg-primary text-primary-foreground">
        <BriefcaseBusiness className="size-4" />
      </span>
      JobWatch
    </a>
  );
}
