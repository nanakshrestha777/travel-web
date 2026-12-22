"use server";

import { revalidatePath } from "next/cache";
import { isProposalToken } from "@/lib/proposal";
import { visitorHeaders } from "@/lib/visitor";

const apiUrl = process.env.API_URL ?? "http://localhost:4000/api/v1";

// null while nothing went wrong; otherwise the message to show above the form.
export type AnswerState = { error: string } | null;

function readText(form: FormData, name: string, longest: number): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim().slice(0, longest) : "";
}

// Both answers go to the API the same way. The visitor's browser never talks to the API.
async function sendAnswer(token: string, action: "approve" | "request-changes", body: object): Promise<AnswerState> {
  try {
    const response = await fetch(`${apiUrl}/proposals/shared/${token}/${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await visitorHeaders()) },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });

    if (response.ok) {
      revalidatePath(`/proposals/${token}`); // show the page again with the new status
      return null;
    }
    if (response.status === 409) return { error: "This quote has already been answered. Please reload the page." };
    if (response.status === 410) return { error: "This quote has expired. Contact us and we will send a new one." };
    if (response.status === 429) return { error: "Too many tries. Please wait a few minutes, or call us." };

    console.error("The API refused a quote answer with status", response.status);
    return { error: "We couldn't save your answer. Please try again, or contact us." };
  } catch (error) {
    console.error("Could not send a quote answer to the API:", error);
    return { error: "We couldn't save your answer right now. Please try again soon, or contact us." };
  }
}

export async function approveQuote(token: string, _previous: AnswerState, form: FormData): Promise<AnswerState> {
  if (!isProposalToken(token)) return { error: "This link is not valid." };

  const name = readText(form, "approved_by_name", 120);
  if (name.length < 2) return { error: "Please write your full name." };
  if (form.get("accept_terms") !== "yes") return { error: "Please tick the box to accept the quote." };

  return sendAnswer(token, "approve", { approved_by_name: name, accept_terms: true });
}

export async function requestChanges(token: string, _previous: AnswerState, form: FormData): Promise<AnswerState> {
  if (!isProposalToken(token)) return { error: "This link is not valid." };

  const changes = readText(form, "change_summary", 2000);
  if (changes.length < 5) return { error: "Please tell us what you would like to change." };

  return sendAnswer(token, "request-changes", { change_summary: changes });
}
