import type { TourSearch } from "./tourSearch";

// Gets destinations and tours from our own API (the ../api project).
// This code runs on the website's server, so visitors never contact the API directly.

const apiUrl = process.env.API_URL ?? "http://localhost:4000/api/v1";

const secondsToRemember = 60; // changes in the database appear on the website within about a minute
const longestWaitInMilliseconds = 5000;
const listLimit = "100"; // the most the API allows in one answer

// The names below match the fields sent by the API.
export type Destination = {
  id: string;
  slug: string;
  name: string;
  best_season: string | null;
};

export type Tour = {
  id: string;
  title: string;
  summary: string | null;
  destination_slug: string;
  duration_days: number;
  difficulty: "easy" | "moderate" | "challenging" | "strenuous";
  min_group_size: number;
  max_group_size: number | null;
  base_price_paisa: number;
  currency: string;
};

// Returns null when the API cannot be reached, so the page can show a message instead of crashing.
async function getList<Item>(path: string, filters: URLSearchParams): Promise<Item[] | null> {
  filters.set("limit", listLimit);

  try {
    const response = await fetch(`${apiUrl}${path}?${filters}`, {
      next: { revalidate: secondsToRemember },
      signal: AbortSignal.timeout(longestWaitInMilliseconds),
    });

    if (!response.ok) {
      throw new Error(`The API answered with status ${response.status}`);
    }

    const body: { data: Item[] } = await response.json();
    return body.data;
  } catch (error) {
    console.error(`Could not load ${path} from the API:`, error);
    return null;
  }
}

export function getDestinations(): Promise<Destination[] | null> {
  return getList<Destination>("/destinations", new URLSearchParams());
}

export function getTours(search: TourSearch): Promise<Tour[] | null> {
  const filters = new URLSearchParams();

  if (search.destination !== "all") {
    filters.set("destination", search.destination);
  }
  if (search.maxDays !== "all") {
    filters.set("max_days", String(search.maxDays));
  }

  return getList<Tour>("/packages", filters);
}
