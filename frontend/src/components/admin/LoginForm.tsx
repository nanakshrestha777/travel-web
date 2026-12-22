"use client";

import { useActionState } from "react";
import { logIn } from "@/app/admin/actions";

export function LoginForm() {
  const [state, action, busy] = useActionState(logIn, null);

  return (
    <form action={action} className="enquiry-form">
      {state && (
        <p className="form-message" role="alert">
          {state.error}
        </p>
      )}
      <div className="form-field">
        <label className="field-label" htmlFor="email">
          Email
        </label>
        <input id="email" name="email" type="email" autoComplete="username" required defaultValue={state?.email} />
      </div>
      <div className="form-field">
        <label className="field-label" htmlFor="password">
          Password
        </label>
        <input id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      <button className="button" type="submit" disabled={busy}>
        {busy ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
