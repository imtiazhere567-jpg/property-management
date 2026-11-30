"use server";

import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { DEMO_EMAIL, DEMO_PASSWORD } from "@/lib/demo-login";
import { setSession } from "@/lib/server/session";

export async function loginAction(_prev: { error: string } | null, form: FormData) {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  if (email !== DEMO_EMAIL || password !== DEMO_PASSWORD) return { error: "That email and password don't match. Use the demo account below." };
  await getDb(); // make sure the demo database exists before the first page loads
  await setSession("u_owner");
  redirect("/dashboard");
}
