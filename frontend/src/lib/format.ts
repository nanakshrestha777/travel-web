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

export function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}
