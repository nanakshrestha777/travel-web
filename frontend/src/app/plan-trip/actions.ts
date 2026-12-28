"use server";

import { getTourDetail } from "@/lib/api";
import { contactChoices, selfDriveNote, todayInNepal, type EnquiryFields, type EnquiryState } from "@/lib/enquiry";
import { visitorHeaders } from "@/lib/visitor";

const apiUrl = process.env.API_URL ?? "http://localhost:4000/api/v1";

type Errors = Partial<Record<keyof EnquiryFields, string>>;

function readText(form: FormData, name: string, longest: number): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim().slice(0, longest) : "";
}

function readForm(form: FormData): EnquiryFields {
  return {
    full_name: readText(form, "full_name", 120),
    phone: readText(form, "phone", 30),
    email: readText(form, "email", 254),
    preferred_contact: readText(form, "preferred_contact", 20),
    origin: readText(form, "origin", 120),
    destinations: form
      .getAll("destinations")
      .filter((value): value is string => typeof value === "string")
      .map((value) => value.trim().slice(0, 120))
      .filter(Boolean)
      .slice(0, 20),
    start_date: readText(form, "start_date", 10),
    end_date: readText(form, "end_date", 10),
    adult_count: readText(form, "adult_count", 3),
    child_count: readText(form, "child_count", 3),
    budget_npr: readText(form, "budget_npr", 12),
    self_drive: readText(form, "self_drive", 3) === "yes" ? "yes" : "", // a ticked box sends "yes"
    special_needs: readText(form, "special_needs", 1500),
  };
}

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const phonePattern = /^\+?[0-9 ()-]{7,20}$/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function wholeNumber(text: string, smallest: number, largest: number): number | null {
  if (!/^\d+$/.test(text)) {
    return null;
  }
  const number = Number(text);
  return number >= smallest && number <= largest ? number : null;
}

function check(values: EnquiryFields): Errors {
  const errors: Errors = {};
  const today = todayInNepal();

  if (values.full_name.length < 2) errors.full_name = "Please write your name.";
  if (!values.phone && !values.email) errors.phone = "Please give a phone number or an email address.";
  if (values.phone && !phonePattern.test(values.phone)) errors.phone = "Please check the phone number.";
  if (values.email && !emailPattern.test(values.email)) errors.email = "Please check the email address.";
  if (!contactChoices.some((choice) => choice.value === values.preferred_contact)) {
    errors.preferred_contact = "Please choose how we should contact you.";
  }
  if (!values.origin) errors.origin = "Please tell us where you start from.";
  if (values.destinations.length === 0) errors.destinations = "Please choose at least one place.";

  if (!datePattern.test(values.start_date) || values.start_date < today) {
    errors.start_date = "Please choose a start date from today on.";
  }
  if (!datePattern.test(values.end_date)) {
    errors.end_date = "Please choose an end date.";
  } else if (values.end_date < values.start_date) {
    errors.end_date = "The end date can't be before the start date.";
  }

  if (wholeNumber(values.adult_count, 1, 200) === null) errors.adult_count = "At least 1 adult.";
  if (wholeNumber(values.child_count, 0, 200) === null) errors.child_count = "Use 0 if no children.";
  if (values.budget_npr && wholeNumber(values.budget_npr, 1, 100_000_000) === null) {
    errors.budget_npr = "Write the budget in rupees, numbers only.";
  }
  return errors;
}

function editing(values: EnquiryFields, message: string, errors: Errors = {}): EnquiryState {
  return { status: "editing", values, errors, message };
}

// Runs on the website's server when the form is sent. The visitor's browser never talks to the API.
export async function sendEnquiry(_previous: EnquiryState, form: FormData): Promise<EnquiryState> {
  const values = readForm(form);

  // A hidden field that people never see. Spam robots fill it in; we quietly drop those.
  if (readText(form, "website", 200)) {
    return { status: "sent", reference: "received" };
  }

  const errors = check(values);
  if (Object.keys(errors).length > 0) {
    return editing(values, "Please fix the marked fields.", errors);
  }

  // The tour title comes from our own API, not from the form, so it can't be made up.
  const notes: string[] = [];
  const tourSlug = readText(form, "tour", 120);
  if (tourSlug) {
    const tour = await getTourDetail(tourSlug);
    if (tour && tour !== "missing") {
      notes.push(`Interested in the tour: ${tour.title}`);
    }
  }
  if (values.special_needs) {
    notes.push(values.special_needs);
  }

  const budget = values.budget_npr ? Number(values.budget_npr) * 100 : null; // the API keeps money in paisa

  const body = {
    origin: values.origin,
    destinations: values.destinations,
    start_date: values.start_date,
    end_date: values.end_date,
    adult_count: Number(values.adult_count),
    child_count: Number(values.child_count),
    budget_max_paisa: budget,
    vehicle_pref: values.self_drive ? selfDriveNote : null,
    special_needs: notes.length > 0 ? notes.join("\n\n") : null,
    customer: {
      full_name: values.full_name,
      ...(values.phone && { phone: values.phone }),
      ...(values.email && { email: values.email }),
      preferred_contact: values.preferred_contact,
    },
  };

  try {
    const response = await fetch(`${apiUrl}/enquiries`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await visitorHeaders()) },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });

    if (response.status === 429) {
      return editing(values, "Too many requests from here. Please wait a while, or call us instead.");
    }
    if (!response.ok) {
      console.error("The API refused an enquiry with status", response.status, await response.text());
      return editing(values, "We couldn't send your request. Please check the details, or contact us directly.");
    }

    const answer: { reference_code?: unknown } = await response.json();
    const reference = typeof answer.reference_code === "string" ? answer.reference_code : "received";
    return { status: "sent", reference };
  } catch (error) {
    console.error("Could not send an enquiry to the API:", error);
    return editing(values, "We couldn't send your request right now. Please try again soon, or contact us directly.");
  }
}
