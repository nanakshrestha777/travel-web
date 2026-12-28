"use client";

import { useActionState } from "react";
import { assignEnquiry, closeEnquiry, moveEnquiry, type SaveState } from "@/app/admin/(panel)/enquiries/actions";

type Props = {
  id: string;
  assignedTo: string | null;
  colleagues: { id: string; name: string }[];
  steps: { status: string; label: string }[];
  isClosed: boolean;
};

// Shows what the last save did: a green note when saved, a red one when it failed.
function SaveNote({ state }: { state: SaveState }) {
  if (!state) {
    return null;
  }
  if ("error" in state) {
    return (
      <p className="form-message" role="alert">
        {state.error}
      </p>
    );
  }
  return (
    <p className="form-message form-message-good" role="status">
      {state.saved}
    </p>
  );
}

// What staff can do with a trip request: give it to someone, move it on, or close it.
export function EnquiryControls({ id, assignedTo, colleagues, steps, isClosed }: Props) {
  const [assignState, assign, assigning] = useActionState(assignEnquiry.bind(null, id), null);
  const [moveState, move, moving] = useActionState(moveEnquiry.bind(null, id), null);
  const [closeState, close, closing] = useActionState(closeEnquiry.bind(null, id), null);
  const busy = assigning || moving || closing;

  return (
    <div className="admin-controls">
      <form action={assign} className="enquiry-form">
        <SaveNote state={assignState} />
        <div className="form-field">
          <label className="field-label" htmlFor="assigned_to">
            Who looks after this request
          </label>
          {/* key: draws the list again after a save, so it shows the saved person */}
          <select key={assignedTo ?? "nobody"} id="assigned_to" name="assigned_to" defaultValue={assignedTo ?? ""}>
            <option value="">Nobody yet</option>
            {colleagues.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </select>
        </div>
        <button className="button button-small" type="submit" disabled={busy}>
          {assigning ? "Saving…" : "Save"}
        </button>
      </form>

      {!isClosed && (
        <>
          {steps.length > 0 && (
            <form action={move} className="enquiry-form admin-steps">
              <SaveNote state={moveState} />
              <p className="field-label">Next step</p>
              {steps.map((step) => (
                <button key={step.status} className="button button-small" name="status" value={step.status} disabled={busy}>
                  {step.label}
                </button>
              ))}
            </form>
          )}

          <details className="quote-changes">
            <summary>Close this request</summary>
            <form action={close} className="enquiry-form">
              <SaveNote state={closeState} />
              <div className="form-field">
                <label className="field-label" htmlFor="close_status">
                  What happened
                </label>
                <select id="close_status" name="status" defaultValue="CANCELLED">
                  <option value="CANCELLED">The customer cancelled</option>
                  <option value="LOST">We lost the trip (no answer, or went elsewhere)</option>
                </select>
              </div>
              <div className="form-field">
                <label className="field-label" htmlFor="close_reason">
                  Reason
                </label>
                <textarea id="close_reason" name="reason" rows={3} required minLength={3} maxLength={1000} />
              </div>
              <p className="field-hint">A closed request can&apos;t be opened again.</p>
              <button className="button button-small button-quiet" type="submit" disabled={busy}>
                {closing ? "Closing…" : "Close request"}
              </button>
            </form>
          </details>
        </>
      )}
    </div>
  );
}
