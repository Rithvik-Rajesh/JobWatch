import { BriefcaseBusiness } from "lucide-react";
import { Link } from "@/lib/router";

export function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2 text-lg font-extrabold tracking-tight">
      <span className="grid size-7 place-items-center rounded-xl bg-primary text-primary-foreground">
        <BriefcaseBusiness className="size-4" />
      </span>
      JobWatch
    </Link>
  );
}
