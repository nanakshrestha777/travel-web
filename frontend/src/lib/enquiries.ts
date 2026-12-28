import { redirect } from "next/navigation";
import { isStaffRole, roleNames, staffFetch } from "./staff";

// Trip requests ("enquiries") as the staff area sees them.

// Every step a trip request can be at, with the words staff see for it.
export const statusNames = {
  ENQUIRY_NEW: "New",
  IN_REVIEW: "In review",
  AVAILABILITY_PENDING: "Checking availability",
  PROPOSAL_DRAFT: "Writing quote",
  QUOTE_SENT: "Quote sent",
  CHANGES_REQUESTED: "Changes requested",
  CUSTOMER_APPROVED: "Approved by customer",
  HOLD_CONFIRMED: "Hold confirmed",
  PAYMENT_PENDING: "Waiting for payment",
  BOOKING_CONFIRMED: "Booking confirmed",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  LOST: "Lost",
} as const;

export type EnquiryStatus = keyof typeof statusNames;

export function isEnquiryStatus(value: unknown): value is EnquiryStatus {
  return typeof value === "string" && value in statusNames;
}

// A request that reached one of these is finished and can't be changed any more.
export const closedStatuses: EnquiryStatus[] = ["COMPLETED", "CANCELLED", "LOST"];

// The steps staff move by hand on the request page. The API checks every move again.
// Later steps (quote sent, approved, paid) happen by themselves when a quote or booking changes.
export const nextSteps: Partial<Record<EnquiryStatus, { status: EnquiryStatus; label: string }[]>> = {
  ENQUIRY_NEW: [{ status: "IN_REVIEW", label: "Start working on it" }],
  IN_REVIEW: [{ status: "AVAILABILITY_PENDING", label: "Checking hotels and transport" }],
  AVAILABILITY_PENDING: [{ status: "IN_REVIEW", label: "Back to review" }],
};

// The colour of the status label: new, in progress, good news, or closed.
export function statusColour(status: EnquiryStatus): "new" | "busy" | "good" | "closed" {
  if (status === "ENQUIRY_NEW" || status === "CHANGES_REQUESTED") return "new";
  if (status === "CANCELLED" || status === "LOST") return "closed";
  if (["CUSTOMER_APPROVED", "HOLD_CONFIRMED", "BOOKING_CONFIRMED", "COMPLETED"].includes(status)) return "good";
  return "busy";
}

export type Enquiry = {
  id: string;
  reference_code: string;
  status: EnquiryStatus;
  origin: string;
  destinations: string[];
  start_date: string; // "2026-03-10"
  end_date: string;
  adult_count: number;
  child_count: number;
  budget_min_paisa: number | null;
  budget_max_paisa: number | null;
  currency: string;
  accommodation_pref: string | null;
  vehicle_pref: string | null;
  activities_pref: string[];
  special_needs: string | null;
  source_channel: string;
  assigned_to: string | null;
  assigned_to_name: string | null;
  lost_reason: string | null;
  created_at: string;
  customer_name: string;
  customer_phone: string | null;
  customer_email: string | null;
};

export type EnquiryQuote = {
  id: string;
  proposal_code: string;
  version: number;
  title: string;
  status: string;
  total_sell_paisa: number;
};

export type EnquiryDetail = Enquiry & { proposals: EnquiryQuote[] };

export type EnquiryList = { data: Enquiry[]; page: number; limit: number; total: number };

export type Colleague = { id: string; name: string };

// The API's ids look like 3f2b8c1e-.... Checked before an id goes into an API address.
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isId(value: string): boolean {
  return idPattern.test(value);
}

// Reads one answer from the API. null means the API could not give it.
async function readJson<T>(path: string): Promise<T | "missing" | null> {
  let response: Response;
  try {
    response = await staffFetch(path);
  } catch (error) {
    console.error("Could not reach the API for", path.split("?")[0], error);
    return null;
  }

  if (response.status === 401) {
    redirect("/admin/login"); // the sign-in ran out
  }
  if (response.status === 404) {
    return "missing";
  }
  if (!response.ok) {
    console.error("The API answered", response.status, "for", path.split("?")[0]);
    return null;
  }
  return (await response.json()) as T;
}

// One page of trip requests, newest first. search looks in the reference, name, email and phone.
export async function listEnquiries(search: string, status: EnquiryStatus | "", page: number): Promise<EnquiryList | null> {
  const query = new URLSearchParams({ page: String(page), limit: "20" });
  if (search) query.set("q", search);
  if (status) query.set("status", status);

  const list = await readJson<EnquiryList>(`/staff/enquiries?${query}`);
  return list === "missing" ? null : list;
}

export async function getEnquiry(id: string): Promise<EnquiryDetail | "missing" | null> {
  if (!isId(id)) {
    return "missing";
  }
  return readJson<EnquiryDetail>(`/staff/enquiries/${id}`);
}

// Staff members a request can be given to.
export async function listColleagues(): Promise<Colleague[]> {
  const list = await readJson<{ data: { id: string; full_name: string; role: string }[] }>(
    "/staff/users?status=active&limit=100",
  );
  if (list === null || list === "missing") {
    return [];
  }
  return list.data
    .filter((user) => isStaffRole(user.role))
    .map((user) => ({ id: user.id, name: `${user.full_name} (${roleNames[user.role as keyof typeof roleNames]})` }));
}
