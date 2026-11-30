"use client";

import { useActionState } from "react";
import { LogIn } from "lucide-react";
import { buttonClass } from "@/components/ui";
import { loginAction } from "./actions";

const field = "h-12 w-full rounded-xl border border-sand-200 bg-white px-4 text-[15px] outline-none focus:border-espresso-900 focus:ring-2 focus:ring-terracotta-100";

export function LoginForm({ email, password }: { email: string; password: string }) {
  const [state, action, pending] = useActionState(loginAction, null);
  return (
    <form action={action} className="mt-7 flex flex-col gap-4">
      <div>
        <label htmlFor="email" className="mb-1.5 block text-sm font-bold">Email</label>
        <input id="email" name="email" type="email" autoComplete="username" defaultValue={email} required className={field} />
      </div>
      <div>
        <label htmlFor="password" className="mb-1.5 block text-sm font-bold">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" defaultValue={password} required className={field} />
      </div>
      {state?.error && <p role="alert" className="rounded-xl bg-st-red-soft px-4 py-2.5 text-sm font-semibold text-st-red">{state.error}</p>}
      <button type="submit" disabled={pending} className={buttonClass("primary", "md", "h-12 w-full text-[15px]")}>
        <LogIn size={18} aria-hidden="true" />
        {pending ? "Logging in…" : "Log in"}
      </button>
    </form>
  );
}
