// Loads a trip quote (the API calls it a "proposal") with the private link sent to a traveller.
// This code runs only on the website's server. The link token is never sent to the browser's scripts.

import { visitorHeaders } from "./visitor";

const apiUrl = process.env.API_URL ?? "http://localhost:4000/api/v1";

// The API makes each token from 32 random bytes written in base64url: always 43 letters,
// numbers, "-" or "_". Anything else is refused before it reaches the API.
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;

export function isProposalToken(value: string): boolean {
  return tokenPattern.test(value);
}

// Only what the traveller may see. The API already leaves out our costs, margins and suppliers.
export type ProposalDay = {
  id: string;
  day_number: number;
  trip_date: string | null;
  title: string;
  description: string | null;
  meals_included: string[];
  overnight_location: string | null;
};

export type ProposalLine = {
  id: string;
  title: string;
  description: string | null;
  quantity: number;
  unit_label: string | null;
  sell_price_paisa: number;
};

export type ProposalStatus =
  | "QUOTE_SENT"
  | "CHANGES_REQUESTED"
  | "CUSTOMER_APPROVED"
  | "SUPERSEDED"
  | "EXPIRED"
  | "REJECTED";

export type Proposal = {
  proposal_code: string;
  enquiry_reference: string;
  version: number;
  title: string;
  inclusions: string[];
  exclusions: string[];
  currency: string;
  subtotal_sell_paisa: number;
  discount_paisa: number;
  tax_total_paisa: number;
  total_sell_paisa: number;
  status: ProposalStatus;
  expiry_at: string | null;
  approved_at: string | null;
  is_expired: boolean;
  days: ProposalDay[];
  lines: ProposalLine[];
};

// "missing" means no quote has this link; null means the API could not be reached.
export async function getProposal(token: string): Promise<Proposal | "missing" | null> {
  if (!isProposalToken(token)) {
    return "missing";
  }

  try {
    const response = await fetch(`${apiUrl}/proposals/shared/${token}`, {
      headers: await visitorHeaders(),
      cache: "no-store", // private to one traveller: never keep a copy
      signal: AbortSignal.timeout(5000),
    });

    if (response.status === 404) {
      return "missing";
    }
    if (!response.ok) {
      throw new Error(`The API answered with status ${response.status}`);
    }

    return (await response.json()) as Proposal;
  } catch (error) {
    // The token is left out of the log on purpose: it works like a password.
    console.error("Could not load a shared quote from the API:", error);
    return null;
  }
}
