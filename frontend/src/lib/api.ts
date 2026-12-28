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
  slug: string;
  title: string;
  summary: string | null;
  destination_slug: string;
  destination_name: string;
  is_featured: boolean;
  highlights: string[];
  avg_rating: number | string; // sent as text on some pages, for example "4.50"
  review_count: number | string;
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

// ---------- Detail pages ----------

export type ItineraryDay = {
  day_number: number;
  title: string;
  description: string | null;
  meals_included: string[];
  overnight_location: string | null;
};

export type Review = {
  id: string;
  rating: number;
  title: string | null;
  comment: string | null;
  reviewer_name: string;
  is_verified_booking: boolean;
  published_at: string | null;
};

export type TourDetail = Tour & {
  duration_nights: number | null;
  theme: string | null;
  best_season: string | null;
  inclusions: string[];
  exclusions: string[];
  itinerary: ItineraryDay[];
  reviews: Review[];
};

export type DestinationDetail = Destination & {
  region: string | null;
  summary: string | null;
  safety_info: string | null;
  practical_info: Record<string, unknown>;
  packages: Tour[];
};

// "missing" means the API answered that nothing has this address; null means the API could not be reached.
export type DetailResult<Item> = Item | "missing" | null;

// Slugs only ever hold small letters, numbers and dashes. Anything else is refused
// before it is sent to the API, so a strange address can never change the API request.
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isSlug(value: string): boolean {
  return value.length <= 120 && slugPattern.test(value);
}

async function getOne<Item>(path: string, slug: string): Promise<DetailResult<Item>> {
  if (!isSlug(slug)) {
    return "missing";
  }

  try {
    const response = await fetch(`${apiUrl}${path}/${encodeURIComponent(slug)}`, {
      next: { revalidate: secondsToRemember },
      signal: AbortSignal.timeout(longestWaitInMilliseconds),
    });

    if (response.status === 404) {
      return "missing";
    }
    if (!response.ok) {
      throw new Error(`The API answered with status ${response.status}`);
    }

    return (await response.json()) as Item;
  } catch (error) {
    console.error(`Could not load ${path}/${slug} from the API:`, error);
    return null;
  }
}

export function getTourDetail(slug: string): Promise<DetailResult<TourDetail>> {
  return getOne<TourDetail>("/packages", slug);
}

export function getDestinationDetail(slug: string): Promise<DetailResult<DestinationDetail>> {
  return getOne<DestinationDetail>("/destinations", slug);
}
