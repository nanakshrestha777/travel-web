"use server";

import { redirect } from "next/navigation";
import { endSession, isStaffRole, saveSession } from "@/lib/staff";
import { visitorHeaders } from "@/lib/visitor";

const apiUrl = process.env.API_URL ?? "http://localhost:4000/api/v1";

export type LoginState = { error: string; email: string } | null;

export async function logIn(_previous: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").trim().slice(0, 254);
  const password = String(form.get("password") ?? "").slice(0, 200);
  if (!email || !password) {
    return { error: "Please write your email and password.", email };
  }

  let answer: Response;
  try {
    answer = await fetch(`${apiUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await visitorHeaders()) },
      body: JSON.stringify({ email, password }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
  } catch (error) {
    console.error("Could not reach the API to sign in:", error);
    return { error: "Signing in is not possible right now. Please try again soon.", email };
  }

  if (answer.status === 429) {
    return { error: "Too many tries. Please wait 15 minutes and try again.", email };
  }
  if (!answer.ok) {
    // The same message for a wrong email or a wrong password, so nobody can find out which emails exist.
    return { error: "Email or password is incorrect.", email };
  }

  const { token, user } = (await answer.json()) as { token: string; user: { role: string } };
  if (!isStaffRole(user.role)) {
    return { error: "This account can't use the staff area.", email };
  }

  await saveSession(token);
  redirect("/admin");
}

export async function logOut() {
  await endSession();
  redirect("/admin/login");
}
