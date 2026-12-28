import type { Tour } from "./api";

// The API stores money in paisa: 100 paisa = 1 rupee.
export function formatPrice(priceInPaisa: number, currency: string): string {
  const price = priceInPaisa / 100;
  return `${currency} ${price.toLocaleString("en-US")}`;
}

export function formatDays(days: number): string {
  return days === 1 ? "1 day" : `${days} days`;
}

export function formatGroupSize(tour: Tour): string {
  if (tour.max_group_size === null) {
    return `${tour.min_group_size} or more people`;
  }
  return `${tour.min_group_size} to ${tour.max_group_size} people`;
}

// Turns a plain date from the API ("2026-03-10") into "10 Mar 2026".
export function formatDate(date: string): string {
  return new Date(`${date.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

// Turns a moment from the API into Nepal time: "10 Mar 2026, 14:05".
export function formatDateTime(moment: string): string {
  return new Date(moment).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kathmandu",
  });
}

export function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}
