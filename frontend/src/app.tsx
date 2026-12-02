import { useCallback, useEffect, useState } from "react";
import { AtsPage } from "@/features/ats/ats-page";
import { LoginPage } from "@/features/auth/login-page";
import { NovaPage } from "@/features/nova/nova-page";
import { JobsPage } from "@/features/jobs/jobs-page";
import { ResumePage } from "@/features/resume/resume-page";
import { SettingsPage } from "@/features/settings/settings-page";
import { api, UNAUTHORIZED } from "@/lib/api";
import { usePath } from "@/lib/router";
import { useStored } from "@/lib/storage";

export interface Shell {
  theme: string;
  onToggleTheme: () => void;
  onLogout: () => void;
}

export function App() {
  const [auth, setAuth] = useState<"checking" | "in" | "out">("checking");
  const [theme, setTheme] = useStored("theme", "light");
  const path = usePath();

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  useEffect(() => {
    const signOut = () => setAuth("out");
    window.addEventListener(UNAUTHORIZED, signOut);
    api("/auth/me").then(() => setAuth("in")).catch(signOut);
    return () => window.removeEventListener(UNAUTHORIZED, signOut);
  }, []);

  const onLogout = useCallback(async () => {
    await api("/auth/logout", { method: "POST" }).catch(() => {});
    setAuth("out");
  }, []);

  if (auth === "checking") return null;
  if (auth === "out") return <LoginPage onSuccess={() => setAuth("in")} />;
  const shell: Shell = { theme, onToggleTheme: () => setTheme(theme === "dark" ? "light" : "dark"), onLogout };
  if (path === "/settings") return <SettingsPage {...shell} />;
  if (path === "/resume") return <ResumePage {...shell} />;
  if (path === "/ats") return <AtsPage {...shell} />;
  if (path === "/nova") return <NovaPage {...shell} />;
  return <JobsPage {...shell} />;
}
