"use client";

import Link from "next/link";
import { useActionState } from "react";
import { sendEnquiry } from "@/app/plan-trip/actions";
import { nextSteps } from "@/data/promises";
import { contactChoices, type EnquiryFields, type EnquiryState } from "@/lib/enquiry";

type EnquiryFormProps = {
  destinationNames: string[];
  startValues: EnquiryFields;
  tourSlug: string | null; // set when the visitor came from a tour page
  today: string;
};

export function EnquiryForm({ destinationNames, startValues, tourSlug, today }: EnquiryFormProps) {
  const firstState: EnquiryState = { status: "editing", values: startValues, errors: {}, message: "" };
  const [state, formAction, isSending] = useActionState(sendEnquiry, firstState);

  if (state.status === "sent") {
    return (
      <div className="form-done" role="status">
        <p className="form-done-mark" aria-hidden="true">
          ✓
        </p>
        <h2>Thank you, we have your request</h2>
        {state.reference !== "received" && (
          <p>
            Your reference is <strong className="reference-code">{state.reference}</strong>. Please keep it for when we
            contact you.
          </p>
        )}
        <p>A travel consultant will get back to you within one working day with a plan and price.</p>
        {/* Step one is already done, so the visitor can see how close the trip is. */}
        <ol className="next-steps next-steps-done">
          {nextSteps.map((step) => (
            <li key={step.title}>
              <strong>{step.title}</strong>
              <span>{step.text}</span>
            </li>
          ))}
        </ol>
        <p className="page-actions">
          <Link className="button" href="/#tours">
            Keep browsing tours
          </Link>
        </p>
      </div>
    );
  }

  const { values, errors } = state;

  // Gives an input its error message, read out by screen readers when the field is focused.
  function errorFor(name: keyof EnquiryFields) {
    const message = errors[name];
    return {
      "aria-invalid": message ? true : undefined,
      "aria-describedby": message ? `${name}-error` : undefined,
    };
  }

  function errorText(name: keyof EnquiryFields) {
    const message = errors[name];
    return message ? (
      <p className="field-error" id={`${name}-error`}>
        {message}
      </p>
    ) : null;
  }

  return (
    <form className="enquiry-form" action={formAction} noValidate>
      {/* Showing the whole path first makes a form feel shorter and safer to start. */}
      <ol className="next-steps" aria-label="What happens next">
        {nextSteps.map((step) => (
          <li key={step.title}>
            <strong>{step.title}</strong>
            <span>{step.text}</span>
          </li>
        ))}
      </ol>

      {state.message && (
        <p className="form-message" role="alert">
          {state.message}
        </p>
      )}

      {tourSlug && <input type="hidden" name="tour" value={tourSlug} />}

      {/* Hidden from people; only spam robots fill it in. */}
      <div className="trap" aria-hidden="true">
        <label htmlFor="website">Leave this empty</label>
        <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      <fieldset>
        <legend>
          <span className="legend-step">Step 1 of 2</span>
          Your trip
        </legend>

        <div className="form-field">
          <span className="field-label" id="destinations-label">
            Where do you want to go?
          </span>
          <div className="choice-grid" role="group" aria-labelledby="destinations-label" {...errorFor("destinations")}>
            {destinationNames.map((name) => (
              <label className="choice" key={name}>
                <input
                  type="checkbox"
                  name="destinations"
                  value={name}
                  defaultChecked={values.destinations.includes(name)}
                />
                {name}
              </label>
            ))}
          </div>
          {errorText("destinations")}
        </div>

        <div className="form-row">
          <div className="form-field">
            <label htmlFor="start_date">Start date</label>
            <input id="start_date" name="start_date" type="date" min={today} required defaultValue={values.start_date} {...errorFor("start_date")} />
            {errorText("start_date")}
          </div>
          <div className="form-field">
            <label htmlFor="end_date">End date</label>
            <input id="end_date" name="end_date" type="date" min={today} required defaultValue={values.end_date} {...errorFor("end_date")} />
            {errorText("end_date")}
          </div>
        </div>

        <div className="form-row">
          <div className="form-field">
            <label htmlFor="adult_count">Adults</label>
            <input id="adult_count" name="adult_count" type="number" min={1} max={200} required defaultValue={values.adult_count} {...errorFor("adult_count")} />
            {errorText("adult_count")}
          </div>
          <div className="form-field">
            <label htmlFor="child_count">Children</label>
            <input id="child_count" name="child_count" type="number" min={0} max={200} defaultValue={values.child_count} {...errorFor("child_count")} />
            {errorText("child_count")}
          </div>
        </div>

        <div className="form-row">
          <div className="form-field">
            <label htmlFor="origin">Starting from</label>
            <input id="origin" name="origin" type="text" maxLength={120} required defaultValue={values.origin} {...errorFor("origin")} />
            {errorText("origin")}
          </div>
          <div className="form-field">
            <label htmlFor="budget_npr">
              Total budget in NPR <span className="optional">(optional)</span>
            </label>
            <input id="budget_npr" name="budget_npr" type="number" min={1} inputMode="numeric" defaultValue={values.budget_npr} {...errorFor("budget_npr")} />
            {errorText("budget_npr")}
          </div>
        </div>

        <div className="form-field">
          <span className="field-label" id="self-drive-label">
            Self-drive car rental <span className="optional">(optional)</span>
          </span>
          <div>
            <label className="choice choice-single">
              <input
                type="checkbox"
                name="self_drive"
                value="yes"
                defaultChecked={values.self_drive === "yes"}
                aria-describedby="self-drive-hint"
              />
              I want to rent a car and drive it myself
            </label>
          </div>
          <p className="field-hint" id="self-drive-hint">
            Leave this empty and we arrange a car with a driver. To drive yourself you need a valid driving licence.
          </p>
        </div>

        <div className="form-field">
          <label htmlFor="special_needs">
            Anything else we should know? <span className="optional">(optional)</span>
          </label>
          <textarea id="special_needs" name="special_needs" rows={4} maxLength={1500} defaultValue={values.special_needs} placeholder="Hotel type, food needs, walking ability, things you'd love to do" />
        </div>
      </fieldset>

      <fieldset>
        <legend>
          <span className="legend-step">Step 2 of 2 · almost done</span>
          How we reach you
        </legend>

        <div className="form-field">
          <label htmlFor="full_name">Full name</label>
          <input id="full_name" name="full_name" type="text" maxLength={120} autoComplete="name" required defaultValue={values.full_name} {...errorFor("full_name")} />
          {errorText("full_name")}
        </div>

        <div className="form-row">
          <div className="form-field">
            <label htmlFor="phone">Phone</label>
            <input id="phone" name="phone" type="tel" maxLength={30} autoComplete="tel" placeholder="+977 98XXXXXXXX" defaultValue={values.phone} {...errorFor("phone")} />
            {errorText("phone")}
          </div>
          <div className="form-field">
            <label htmlFor="email">Email</label>
            <input id="email" name="email" type="email" maxLength={254} autoComplete="email" defaultValue={values.email} {...errorFor("email")} />
            {errorText("email")}
          </div>
        </div>

        <div className="form-field">
          <label htmlFor="preferred_contact">Best way to contact you</label>
          <select id="preferred_contact" name="preferred_contact" defaultValue={values.preferred_contact} {...errorFor("preferred_contact")}>
            {contactChoices.map((choice) => (
              <option key={choice.value} value={choice.value}>
                {choice.label}
              </option>
            ))}
          </select>
          {errorText("preferred_contact")}
        </div>
      </fieldset>

      <div className="form-send">
        <button className="button button-large" type="submit" disabled={isSending}>
          {isSending ? "Sending…" : "Send my request"}
        </button>
        <p className="section-note">
          Free, and it doesn’t book anything. We use these details only to plan your trip.
        </p>
      </div>
    </form>
  );
}
