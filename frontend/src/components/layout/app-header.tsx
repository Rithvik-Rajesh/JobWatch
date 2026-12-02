import { LogOut, Moon, Sparkles, Sun } from "lucide-react";
import { Brand } from "@/components/layout/brand";
import { Button } from "@/components/ui/button";
import { Link } from "@/lib/router";

interface Props {
  page: "jobs" | "resume" | "ats" | "nova" | "settings";
  theme: string;
  onToggleTheme: () => void;
  onLogout: () => void;
  children?: React.ReactNode;
}

export function AppHeader({ page, theme, onToggleTheme, onLogout, children }: Props) {
  const link = (href: string, label: React.ReactNode, active: boolean) => (
    <Button asChild variant={active ? "secondary" : "ghost"} size="sm">
      <Link href={href} aria-current={active ? "page" : undefined}>{label}</Link>
    </Button>
  );
  return (
    <header className="sticky top-0 z-30 px-3 pt-3 sm:px-6">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 rounded-[28px] border bg-card/75 py-2 pl-3 pr-2 shadow-lg shadow-black/5 backdrop-blur-xl">
        <Brand />
        <nav className="ml-3 flex gap-1">
          {link("/", "Jobs", page === "jobs")}
          {link("/resume", "Resume", page === "resume")}
          {link("/ats", "ATS match", page === "ats")}
          {link("/nova", <><Sparkles className="text-brand" />Nova</>, page === "nova")}
          {link("/settings", "Settings", page === "settings")}
        </nav>
        <div className="flex-1" />
        {children}
        <Button variant="ghost" size="icon-sm" onClick={onToggleTheme} aria-label="Toggle dark mode">
          {theme === "dark" ? <Sun /> : <Moon />}
        </Button>
        <Button variant="ghost" size="icon-sm" onClick={onLogout} aria-label="Sign out" title="Sign out">
          <LogOut />
        </Button>
      </div>
    </header>
  );
}
