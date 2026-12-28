"use server";

import { revalidatePath } from "next/cache";
import { closedStatuses, isEnquiryStatus, isId } from "@/lib/enquiries";
import { requireStaff, staffFetch } from "@/lib/staff";

// null before anything was sent; then either what went wrong or what was saved.
export type SaveState = { error: string } | { saved: string } | null;

// Sends one change to the API. The API checks the sign-in, the role and the change itself again.
async function saveEnquiry(id: string, changes: object, saved: string): Promise<SaveState> {
  await requireStaff();
  if (!isId(id)) {
    return { error: "This trip request does not exist." };
  }

  try {
    const response = await staffFetch(`/staff/enquiries/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(changes),
    });

    if (response.ok) {
      revalidatePath("/admin/enquiries", "layout"); // show the list and this page again with the change
      return { saved };
    }
    if (response.status === 401) return { error: "Your sign-in has ended. Please sign in again." };
    if (response.status === 403) return { error: "Your role is not allowed to change this." };
    if (response.status === 404) return { error: "This trip request does not exist any more." };
    if (response.status === 422) return { error: "This step is not possible from where the request is now. Reload the page." };

    console.error("The API refused an enquiry change with status", response.status);
    return { error: "The change could not be saved. Please try again." };
  } catch (error) {
    console.error("Could not send an enquiry change to the API:", error);
    return { error: "The change could not be saved right now. Please try again soon." };
  }
}

// Gives the request to a staff member, or to nobody.
export async function assignEnquiry(id: string, _previous: SaveState, form: FormData): Promise<SaveState> {
  const person = String(form.get("assigned_to") ?? "");
  if (person && !isId(person)) {
    return { error: "Please choose a staff member from the list." };
  }
  return saveEnquiry(id, { assigned_to: person || null }, person ? "Assigned." : "Nobody is assigned now.");
}

// Moves the request to its next step. The button that was pressed carries the step.
export async function moveEnquiry(id: string, _previous: SaveState, form: FormData): Promise<SaveState> {
  const status = form.get("status");
  if (!isEnquiryStatus(status) || closedStatuses.includes(status)) {
    return { error: "This step is not possible." };
  }
  return saveEnquiry(id, { status }, "Status changed.");
}

// Closes the request for good: the customer cancelled, or we lost the trip.
export async function closeEnquiry(id: string, _previous: SaveState, form: FormData): Promise<SaveState> {
  const status = form.get("status");
  if (status !== "CANCELLED" && status !== "LOST") {
    return { error: "Please choose why the request is closed." };
  }
  const reason = String(form.get("reason") ?? "").trim().slice(0, 1000);
  if (reason.length < 3) {
    return { error: "Please write a short reason, so the team knows what happened." };
  }
  return saveEnquiry(id, { status, lost_reason: reason }, "Request closed.");
}
