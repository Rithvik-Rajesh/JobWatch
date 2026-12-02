import { useState, type FormEvent } from "react";
import { Brand } from "@/components/layout/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { LogoWall } from "@/features/auth/logo-wall";
import { errorMessage, login } from "@/lib/api";

export function LoginPage({ onSuccess }: { onSuccess: () => void }) {
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      if (await login(username, password)) onSuccess();
      else setError("Invalid username or password");
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      <div className="grid place-items-center p-6">
        <form onSubmit={submit} className="grid w-full max-w-sm gap-3">
          <div className="mb-3 justify-self-center"><Brand /></div>
          <h1 className="text-balance text-center text-4xl font-extrabold leading-tight">Your next role is already out there.</h1>
          <p className="mb-4 text-center text-base text-muted-foreground">Sign in to track your job search</p>
          <Input className="h-12" aria-label="Username" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} />
          <Input className="h-12" aria-label="Password" type="password" autoComplete="current-password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <Button type="submit" size="lg" className="h-12 text-base">Sign in</Button>
          <Notice message={error} />
        </form>
      </div>
      <LogoWall />
    </main>
  );
}
