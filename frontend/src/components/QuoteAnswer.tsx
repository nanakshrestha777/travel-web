"use client";

import { useActionState } from "react";
import { approveQuote, requestChanges } from "@/app/proposals/[token]/actions";

// The two things a traveller can do with an open quote: approve it, or ask for changes.
export function QuoteAnswer({ token }: { token: string }) {
  const [approveState, approve, approving] = useActionState(approveQuote.bind(null, token), null);
  const [changeState, askForChanges, asking] = useActionState(requestChanges.bind(null, token), null);
  const busy = approving || asking;

  return (
    <div className="detail-block quote-answer">
      <h2>Happy with this plan?</h2>
      <form action={approve} className="enquiry-form">
        {approveState && (
          <p className="form-message" role="alert">
            {approveState.error}
          </p>
        )}
        <div className="form-field">
          <label className="field-label" htmlFor="approved_by_name">
            Your full name
          </label>
          <input id="approved_by_name" name="approved_by_name" autoComplete="name" required minLength={2} maxLength={120} />
        </div>
        <label className="choice">
          <input type="checkbox" name="accept_terms" value="yes" required />
          I accept this quote and its price.
        </label>
        <button className="button" type="submit" disabled={busy}>
          {approving ? "Sending…" : "Approve this quote"}
        </button>
      </form>

      <details className="quote-changes">
        <summary>Would you like something changed?</summary>
        <form action={askForChanges} className="enquiry-form">
          {changeState && (
            <p className="form-message" role="alert">
              {changeState.error}
            </p>
          )}
          <div className="form-field">
            <label className="field-label" htmlFor="change_summary">
              What should we change?
            </label>
            <textarea
              id="change_summary"
              name="change_summary"
              rows={4}
              required
              minLength={5}
              maxLength={2000}
              placeholder="For example: a cheaper hotel in Pokhara, or one more night in Chitwan."
            />
          </div>
          <button className="button button-quiet" type="submit" disabled={busy}>
            {asking ? "Sending…" : "Send my changes"}
          </button>
        </form>
      </details>
    </div>
  );
}
